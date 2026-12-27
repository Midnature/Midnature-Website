import { createHmac, timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/lib/supabase/service";

const NEWS: Record<string, string> = { "email.delivered": "delivered", "email.delivery_delayed": "delayed", "email.bounced": "bounced", "email.complained": "complained", "email.failed": "failed", "email.suppressed": "bounced" };

/** Signed by Resend over the number, time and exact body. Older than five minutes is refused, so a copy can't be replayed. */
function signed(raw: string, h: Headers) {
  const secret = process.env.RESEND_WEBHOOK_SECRET, id = h.get("svix-id"), at = h.get("svix-timestamp"), given = h.get("svix-signature");
  if (!secret || !id || !at || !given || !(Math.abs(Date.now() / 1000 - Number(at)) < 300)) return false;
  const want = createHmac("sha256", Buffer.from(secret.trim().replace(/^whsec_/, ""), "base64")).update(`${id}.${at}.${raw}`).digest();
  return given.split(" ").some((s) => { const got = Buffer.from(s.replace(/^v1,/, ""), "base64"); return s.startsWith("v1,") && got.length === want.length && timingSafeEqual(got, want); });
}

/** Resend says here whether an email arrived. It only notes that in the email log. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!signed(raw, request.headers)) return new Response("Invalid signature", { status: 401 });
  const e = JSON.parse(raw) as { type?: string; created_at?: string; data?: { email_id?: string; bounce?: { message?: string } } }, news = NEWS[e.type ?? ""], id = e.data?.email_id;
  if (!news || !id) return new Response("ok");
  const db = serviceClient();
  const { data: known, error: e1 } = await db.from("email_log").select("id").eq("provider_id", id).limit(1);
  if (e1) { console.error("Delivery news not read", e1.message); return new Response("Try again", { status: 500 }); }
  // Resend can be quicker than our own note of the email's number. Ask it to come back; older strangers aren't ours.
  if (!known.length) return Date.now() - Date.parse(e.created_at ?? "") < 120e3 ? new Response("Not written down yet", { status: 503 }) : new Response("ok");
  let q = db.from("email_log").update({ delivery: news, ...(news === "bounced" && { detail: (e.data?.bounce?.message ?? "The address refused it").slice(0, 200) }) }).eq("provider_id", id);
  // News can come out of order: "delayed" and "delivered" never hide something worse or later.
  if (news === "delayed") q = q.is("delivery", null);
  if (news === "delivered") q = q.or("delivery.is.null,delivery.eq.delayed");
  const { error } = await q;
  if (error) { console.error("Delivery news not saved", error.message); return new Response("Try again", { status: 500 }); }
  return new Response("ok");
}
