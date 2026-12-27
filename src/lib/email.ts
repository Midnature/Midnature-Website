import "server-only";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { smtpSend, type Mail } from "@/lib/smtp";
import { serviceClient } from "@/lib/supabase/service";

/* Two ways to send: Resend (RESEND_API_KEY), or a mailbox such as Gmail (SMTP_USER and SMTP_PASSWORD). With both, Resend.
   With neither, nothing is sent and callers are told so. Every try is written to email_log. "Sent" there means the
   service accepted it, not that it was read. */
const env = process.env;
export const emailBy = (): "mailbox" | "resend" | null => (env.RESEND_API_KEY ? "resend" : env.SMTP_USER && env.SMTP_PASSWORD ? "mailbox" : null);
export const emailReady = () => emailBy() !== null;
export const emailFrom = () => env.EMAIL_FROM || (!env.RESEND_API_KEY && env.SMTP_USER ? `MIDNATURE <${env.SMTP_USER}>` : `MIDNATURE <${SUPPORT_EMAIL}>`);
const DAY = 400; // Gmail allows about 500 a day from an ordinary account

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The same words in the shop's colours. The plain text goes along too. */
const page = (text: string) => `<!doctype html><html><body style="margin:0;background:#f9f7f3;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#10342a"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #e2ddd0;border-top:4px solid #c49a45;border-radius:12px"><tr><td style="background:#10342a;padding:18px 28px;font-family:Georgia,serif;font-size:22px;font-weight:bold;letter-spacing:1px;color:#ffffff">MID<span style="color:#c49a45">NATURE</span></td></tr><tr><td style="padding:26px 28px;font-size:15px;line-height:1.6">${text.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${esc(p).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#8a6418">${u.includes("/auth/callback") ? (u.includes("type=recovery") ? "Choose a new password" : "Confirm my email") : u.includes("/account/club") ? "Open my club page" : u.includes("/order/") ? "Open your order" : u.includes("/notify/stop") ? "Stop these alerts" : u}</a>`).replace(/\n/g, "<br>")}</p>`).join("")}</td></tr></table></td></tr></table></body></html>`;

export type Message = { kind: string; to: string; subject: string; text: string; replyTo?: string | null; key?: string };
/** Sends up to 50 and says which were accepted. */
export async function sendEmails(list: Message[]): Promise<boolean[]> {
  const by = emailBy();
  if (!by || !list.length) return list.map(() => false);
  const db = serviceClient();
  let results: (string | null)[];
  const { data: room } = await db.rpc("hit_rate_limit", { p_key: "email-day", p_max: DAY, p_window_seconds: 86400 });
  if (room !== true) results = list.map(() => "Today's sending limit was reached");
  else {
    const mails: Mail[] = list.map((m) => ({ to: m.to, subject: m.subject, text: m.text, html: page(m.text), replyTo: m.replyTo }));
    try {
      if (by === "mailbox") {
        const host = env.SMTP_HOST || "smtp.gmail.com";
        results = await smtpSend({ host, port: Number(env.SMTP_PORT || 465), user: env.SMTP_USER!, password: env.SMTP_PASSWORD!.replace(/\s/g, ""), from: emailFrom(), tls: !(env.SMTP_TLS === "off" && host === "localhost") }, mails);
      } else {
        const row = (m: Message, i: number) => ({ from: emailFrom(), to: [m.to], subject: m.subject.replace(/[\r\n]+/g, " "), text: m.text, html: mails[i].html, ...(m.replyTo && { reply_to: m.replyTo }) });
        // Many go as one request: Resend limits how often it may be called, and so does Cloudflare's free plan.
        const api = env.RESEND_API_URL || "https://api.resend.com/emails", many = list.length > 1;
        const res = await fetch(many ? `${api}/batch` : api, {
          method: "POST", signal: AbortSignal.timeout(10000),
          headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", ...(!many && list[0].key && { "idempotency-key": list[0].key }) },
          body: JSON.stringify(many ? list.map(row) : row(list[0], 0)),
        });
        const said = res.ok ? null : String((await res.json().catch(() => null))?.message ?? "").slice(0, 200);
        results = list.map(() => (res.ok ? null : `Resend said ${res.status}${said ? `: ${said}` : ""}`));
      }
    } catch (e) { console.error("Email not sent", e); results = list.map(() => "The email service couldn't be reached"); }
  }
  const { error } = await db.from("email_log").insert(list.map((m, i) => ({ kind: m.kind, recipient: m.to, subject: m.subject.slice(0, 200), status: results[i] ? "failed" : "sent", detail: results[i] })));
  if (error) console.error("Email log not written", error.message);
  results.forEach((r) => r && console.error("Email not sent:", r));
  return results.map((r) => r === null);
}
/** Sends one. False, never an error, if it couldn't. */
export const sendEmail = async (m: Omit<Message, "kind"> & { kind?: string }) => (await sendEmails([{ kind: "other", ...m }]))[0] ?? false;
