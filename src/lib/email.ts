import "server-only";

export const emailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends one plain email. Returns false, and logs, if it couldn't. */
export async function sendEmail(m: { to: string; subject: string; text: string; replyTo?: string | null; key?: string }) {
  if (!emailReady()) return false;
  try {
    const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", ...(m.key && { "idempotency-key": m.key }) },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject.replace(/[\r\n]+/g, " "), text: m.text, ...(m.replyTo && { reply_to: m.replyTo }) }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error("Email not sent", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.error("Email not sent", e);
    return false;
  }
}
