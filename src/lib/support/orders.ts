import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { after } from "next/server";
import { emailReady, sendEmail } from "@/lib/email";
import { label } from "@/lib/format";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";
import type { Session } from "./session";
import type { Card, OrderCard } from "./types";

/* Order details leave the database only for: the signed-in customer who placed the order, or a chat that has
   proved it with a one-time code sent to the email on the order. An order number alone gets nothing. */

const STAGE: Record<string, string> = { pending_payment: "Waiting for payment", confirmed: "Order placed", processing: "Processing", packed: "Packed", shipped: "Shipped", out_for_delivery: "Out for delivery", delivered: "Delivered", returned: "Returned", cancelled: "Cancelled", expired: "Payment not completed", on_hold: "On hold while we check stock" };
const PAID: Record<string, string> = { unpaid: "Not paid yet", paid: "Payment confirmed", partially_refunded: "Paid, partly refunded", refunded: "Refunded" };
const FIELDS = "id, order_number, created_at, status, payment_status, payment_method, total_paise, courier, tracking_number, tracking_url, estimated_delivery_on, order_items(product_name, variant_label, quantity), order_events(id, status, note, created_at)";

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw joined row */
const toCard = (o: any): OrderCard => ({
  number: o.order_number, placed: o.created_at, items: o.order_items.map((i: { quantity: number; product_name: string; variant_label: string }) => `${i.quantity} × ${i.product_name}, ${i.variant_label}`), total: o.total_paise,
  payment: o.payment_status === "unpaid" && o.payment_method === "cod" ? "Cash on delivery" : PAID[o.payment_status] ?? label(o.payment_status), stage: o.status, stage_label: STAGE[o.status] ?? label(o.status),
  courier: o.courier, tracking: o.tracking_number, url: o.tracking_url, expected: ["delivered", "returned", "cancelled"].includes(o.status) ? null : o.estimated_delivery_on,
  updates: [...o.order_events].sort((a: { id: number }, b: { id: number }) => b.id - a.id).slice(0, 5).map((e: { status: string; note: string | null; created_at: string }) => ({ label: STAGE[e.status] ?? label(e.status), note: e.note, at: e.created_at })),
});

/** Orders this chat is allowed to see right now. */
export async function visibleOrders(s: Session): Promise<OrderCard[]> {
  const db = serviceClient();
  const { data: codes } = await db.from("chat_codes").select("order_id").eq("session_id", s.id).gte("verified_at", new Date(Date.now() - 2 * 3600e3).toISOString());
  const ids = (codes ?? []).map((c) => c.order_id);
  const [own, proved] = await Promise.all([
    s.user_id ? db.from("orders").select(FIELDS).eq("user_id", s.user_id).neq("status", "expired").order("created_at", { ascending: false }).limit(5) : null,
    ids.length ? db.from("orders").select(FIELDS).in("id", ids) : null,
  ]);
  const all = [...(proved?.data ?? []), ...(own?.data ?? [])];
  return [...new Map(all.map((o) => [o.id, o])).values()].map(toCard);
}

const fingerprint = (session: string, code: string) => createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(`${session}:${code}`).digest("hex");
const cleanNumber = (v: string) => v.trim().toUpperCase().replace(/^#/, "").slice(0, 30);
const cleanPhone = (v: string) => v.replace(/\D/g, "").slice(-10);

/** Starts a lookup. The answer is the same whether or not the details match, so nobody can fish for orders. */
export async function startLookup(s: Session, orderNumber: string, phone: string): Promise<{ text: string; cards: Card[] }> {
  const number = cleanNumber(orderNumber);
  const mine = s.user_id ? (await visibleOrders(s)).find((o) => o.number === number) : undefined;
  if (mine) return { text: "Here's the latest on your order.", cards: [{ type: "order", order: mine }] };
  if (!emailReady()) {
    return { text: "To keep orders private I need to send a code to the email on the order, and I can't send emails right now. You can still track it with your order number and phone number, or sign in to see it.", cards: [{ type: "links", items: [{ href: "/track", label: "Track with email" }, { href: "/login?next=/account", label: "Sign in" }] }] };
  }
  if (cleanPhone(phone).length !== 10) return { text: "Please share the order number and the 10-digit phone number used for the order.", cards: [{ type: "track" }] };
  if (!(await withinLimit("chat-code", 6, 3600))) return { text: "That's a lot of tries. For everyone's safety, please wait an hour before trying again, or ask for a person.", cards: [{ type: "handoff", reason: "Couldn't verify an order" }] };
  const db = serviceClient();
  const { data: o } = await db.from("orders").select("id, email, order_number").eq("order_number", number).eq("phone", cleanPhone(phone)).maybeSingle();
  if (o) {
    const { count } = await db.from("chat_codes").select("id", { count: "exact", head: true }).eq("order_id", o.id).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
    if ((count ?? 0) < 4) {
      const code = String(randomInt(0, 1000000)).padStart(6, "0");
      const { error } = await db.from("chat_codes").insert({ session_id: s.id, order_id: o.id, code_hash: fingerprint(s.id, code) });
      if (error) throw new Error(error.message);
      // Sent after we answer, so how long we take doesn't give a match away.
      after(() => sendEmail({ kind: "order-code", to: o.email, subject: `${code} is your MIDNATURE code`, text: `Your code to see order ${o.order_number} in our chat is:\n\n${code}\n\nIt works for 10 minutes. If you didn't ask for it, ignore this email. We'll never call or message you to ask for this code.\n\nMIDNATURE` }));
    }
  }
  return { text: "Thank you. If those details match an order, we've just emailed a 6-digit code to the address used for it. Enter it below to see the order.", cards: [{ type: "code" }] };
}

export async function checkCode(s: Session, code: string): Promise<OrderCard | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const db = serviceClient();
  const { data, error } = await db.rpc("verify_chat_code", { p_session: s.id, p_hash: fingerprint(s.id, code) });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { data: o } = await db.from("orders").select(FIELDS).eq("id", data).single();
  return o ? toCard(o) : null;
}
