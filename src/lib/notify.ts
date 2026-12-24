import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { emailReady, sendEmail, sendEmails } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { orderingOpen } from "@/lib/ordering";
import { serviceClient } from "@/lib/supabase/service";

/* The link at the foot of every alert. It names the product and address, signed so nobody can remove someone else. */
const seal = (s: string) => createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(`alert-stop:${s}`).digest("base64url").slice(0, 32);
const stopLink = (product: string, email: string) => { const p = Buffer.from(`${product}|${email}`).toString("base64url"); return `${siteUrl()}/notify/stop?a=${p}.${seal(p)}`; };
export function readStop(a: unknown): { product: string; email: string } | null {
  const [p, s] = String(a ?? "").split(".");
  if (!p || !s || s.length !== 32 || !timingSafeEqual(Buffer.from(s), Buffer.from(seal(p)))) return null;
  const [product, email] = Buffer.from(p, "base64url").toString().split("|");
  return { product, email };
}
const foot = (product: string, email: string) => `\n\nDidn't ask for this, or changed your mind?\n${stopLink(product, email)}\n\nMIDNATURE`;

export async function confirmAlert(product: string, email: string) {
  if (!emailReady()) return false;
  const db = serviceClient();
  // One address can't be flooded by someone typing it over and over.
  const { data: ok } = await db.rpc("hit_rate_limit", { p_key: `alert-mail:${email}`, p_max: 5, p_window_seconds: 86400 });
  const { data: p } = await db.from("products").select("name, status").eq("id", product).maybeSingle();
  if (ok !== true || !p) return false;
  return sendEmail({ kind: "notify-confirm", to: email, subject: `We'll tell you about ${p.name}`, text: `Hello,\n\nYou asked us to email you when ${p.name} is ${p.status === "coming_soon" ? "launched" : "back in stock"}. We'll write once, as soon as it is.${foot(product, email)}` });
}

/** Tells people waiting for products that can be bought now. At most 50 at a time; the rest go next time. */
export async function tellWaiting(product?: string): Promise<{ sent: number; failed: number; why?: string }> {
  if (!emailReady()) return { sent: 0, failed: 0, why: "Connect an email service first, so messages can really be sent." };
  if (!(await orderingOpen())) return { sent: 0, failed: 0, why: "Ordering is locked, so nobody could buy it yet. Send this once the shop is open." };
  const db = serviceClient();
  let q = db.from("product_alerts").select("product_id, email, product:products!inner(name, slug, status, archived_at, product_variants(available, is_active))").is("notified_at", null).eq("product.status", "active").is("product.archived_at", null).order("created_at").limit(400);
  if (product) q = q.eq("product_id", product);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data as unknown as { product_id: string; email: string; product: { name: string; slug: string; product_variants: { available: number; is_active: boolean }[] } }[]).filter((r) => r.product.product_variants.some((v) => v.is_active && v.available > 0)).slice(0, 50);
  if (!rows.length) return { sent: 0, failed: 0, why: "Nobody is waiting for something that's in stock now." };
  const done = await sendEmails(rows.map((r) => ({ kind: "back-in-stock", to: r.email, subject: `${r.product.name} is here`, text: `Hello,\n\nGood news: ${r.product.name} is available now.\n\n${siteUrl()}/products/${r.product.slug}\n\nThis is the one message you asked for.${foot(r.product_id, r.email)}` })));
  const now = new Date().toISOString();
  for (const id of new Set(rows.map((r) => r.product_id))) {
    const ok = rows.filter((r, i) => r.product_id === id && done[i]).map((r) => r.email);
    if (ok.length) await db.from("product_alerts").update({ notified_at: now }).eq("product_id", id).in("email", ok);
  }
  return { sent: done.filter(Boolean).length, failed: done.filter((x) => !x).length };
}
