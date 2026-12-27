import "server-only";
import { createHash } from "node:crypto";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { plain } from "@/lib/email-design";
import { smtpSend, type Mail } from "@/lib/smtp";
import { serviceClient } from "@/lib/supabase/service";

/* Two ways to send: Resend (RESEND_API_KEY), or a mailbox such as Gmail (SMTP_USER and SMTP_PASSWORD). With both, Resend.
   With neither, nothing is sent and callers are told so. Every try is written to email_log before it goes out. "Sent"
   there means the service accepted it; Resend tells us later whether it arrived (api/resend/webhook). */
const env = process.env;
export const emailBy = (): "mailbox" | "resend" | null => (env.RESEND_API_KEY ? "resend" : env.SMTP_USER && env.SMTP_PASSWORD ? "mailbox" : null);
export const emailReady = () => emailBy() !== null;
/** "Name <address>" or an address. Anything else would make Resend refuse every email, so it is passed over. */
const sender = (v?: string) => { const s = v?.trim().replace(/^"(.*)"$/, "$1"); return s && /^([^<>\r\n]+ )?<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(s) ? s : null; };
export const emailFrom = () => sender(env.RESEND_FROM_EMAIL) ?? sender(env.EMAIL_FROM) ?? `MIDNATURE <${!env.RESEND_API_KEY && env.SMTP_USER ? env.SMTP_USER : SUPPORT_EMAIL}>`;
const DAY = 400; // Gmail allows about 500 a day from an ordinary account

/** With a key, the message goes out once ever: a repeat is dropped, unless the earlier try failed. */
export type Message = { kind: string; to: string; subject: string; text: string; html?: string; replyTo?: string | null; key?: string; order?: string };
type Result = { error: string | null; id?: string | null };

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One call to Resend, for one email or many. A busy or unreachable service gets one more try; the key stops that from sending twice. */
async function resend(list: Message[]): Promise<Result[]> {
  const row = (m: Message) => ({ from: emailFrom(), to: [m.to], subject: m.subject.replace(/[\r\n]+/g, " "), text: m.text, html: m.html ?? plain(m.text), ...(m.replyTo && { reply_to: m.replyTo }) });
  // Many go as one request: Resend limits how often it may be called, and so does Cloudflare's free plan.
  const api = env.RESEND_API_URL || "https://api.resend.com/emails", many = list.length > 1;
  const key = !list.every((m) => m.key) ? null : many ? `batch-${createHash("sha256").update(list.map((m) => m.key).join("|")).digest("hex")}` : list[0].key!;
  const init = { method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", ...(key && { "idempotency-key": key }) }, body: JSON.stringify(many ? list.map(row) : row(list[0])) };
  let why = "The email service couldn't be reached";
  for (let go = 0; go < 2; go++) {
    if (go) await pause(1200);
    let res: Response;
    try { res = await fetch(many ? `${api}/batch` : api, { ...init, signal: AbortSignal.timeout(10000) }); }
    catch (e) { console.error("Resend not reached", e); if (key) continue; break; }
    const j = (await res.json().catch(() => null)) as { id?: string; data?: { id: string }[]; name?: string; message?: string } | null;
    if (res.ok) return list.map((_, i) => ({ error: null, id: many ? j?.data?.[i]?.id : j?.id }));
    // An earlier try with this key did go out, only its answer never reached us.
    if (res.status === 409 && j?.name === "invalid_idempotent_request") return list.map(() => ({ error: null }));
    why = `Resend said ${res.status}${j?.message ? `: ${String(j.message).slice(0, 200)}` : ""}`;
    // One bad address makes Resend refuse the whole batch. A few can go one by one, so the others still arrive.
    if (many && list.length <= 5 && [400, 422].includes(res.status)) { const each: Result[] = []; for (const m of list) { if (each.length) await pause(600); each.push(...(await resend([m]))); } return each; }
    if (res.status !== 429 && res.status !== 409 && !(res.status >= 500 && key)) break;
  }
  return list.map(() => ({ error: why }));
}

/** Sends up to 50 and says which were accepted. Never throws. */
export async function sendEmails(all: Message[]): Promise<boolean[]> {
  const by = emailBy();
  if (!by || !all.length) return all.map(() => false);
  const db = serviceClient();
  try {
    const { data, error } = await db.rpc("claim_emails", { p_mails: all.map((m, n) => ({ n, key: m.key ?? null, kind: m.kind, recipient: m.to, subject: m.subject.slice(0, 200), order_id: m.order ?? null })) });
    if (error) { console.error("Emails not sent: the log couldn't be written", error.message); return all.map(() => false); } // better late than twice
    const log = new Map((data as { n: number; id: number }[]).map((r) => [r.n, r.id]));
    const list = all.filter((_, n) => log.has(n)), ids = all.flatMap((_, n) => log.get(n) ?? []);
    if (!list.length) return all.map(() => false);
    let results: Result[];
    const { data: room } = await db.rpc("hit_rate_limit", { p_key: "email-day", p_max: DAY, p_window_seconds: 86400 });
    if (room !== true) results = list.map(() => ({ error: "Today's sending limit was reached" }));
    else if (by === "resend") results = await resend(list);
    else {
      const mails: Mail[] = list.map((m) => ({ to: m.to, subject: m.subject, text: m.text, html: m.html ?? plain(m.text), replyTo: m.replyTo })), host = env.SMTP_HOST || "smtp.gmail.com";
      results = await smtpSend({ host, port: Number(env.SMTP_PORT || 465), user: env.SMTP_USER!, password: env.SMTP_PASSWORD!.replace(/\s/g, ""), from: emailFrom(), tls: !(env.SMTP_TLS === "off" && host === "localhost") }, mails)
        .then((r) => r.map((error) => ({ error })), (e) => { console.error("Email not sent", e); return list.map(() => ({ error: "The email service couldn't be reached" })); });
    }
    const done = await db.rpc("finish_emails", { p_done: results.map((r, i) => ({ id: ids[i], status: r.error ? "failed" : "sent", detail: r.error, provider_id: r.id ?? null })) });
    if (done.error) console.error("Email log not finished", done.error.message);
    results.forEach((r) => r.error && console.error("Email not sent:", r.error));
    const ok = new Set(ids.filter((_, i) => !results[i].error));
    return all.map((_, n) => ok.has(log.get(n) ?? -1));
  } catch (e) { console.error("Emails not sent", e); return all.map(() => false); }
}
/** Sends one. False, never an error, if it couldn't. */
export const sendEmail = async (m: Omit<Message, "kind"> & { kind?: string }) => (await sendEmails([{ kind: "other", ...m }]))[0] ?? false;
