import "server-only";
import { emailReady, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { date, rupees } from "@/lib/format";
import { billPass } from "@/lib/order-access";
import { orderingAllowedHere } from "@/lib/ordering";
import { serviceClient } from "@/lib/supabase/service";

/** The confirmation, with a link to the bill. Sent once an order is confirmed, from what the database holds.
    Says nothing and returns false when ordering is locked or no email service is connected. */
export async function sendOrderEmail(id: string) {
  if (!orderingAllowedHere() || !emailReady()) return false;
  const db = serviceClient();
  const { data: o } = await db.from("orders").select("kind, user_id, order_number, email, status, total_paise, payment_method, payment_status, is_test, shipping_address, payments(method, reference), order_items(product_name, variant_label, quantity), documents(number, kind)").eq("id", id).maybeSingle();
  if (!o || o.status !== (o.kind === "membership" ? "delivered" : "confirmed")) return false;
  const { data: first } = await db.rpc("hit_rate_limit", { p_key: `order-email:${id}`, p_max: 1, p_window_seconds: 365 * 86400 });
  if (first !== true) return false; // the payment page and the webhook both end up here
  const { data: store } = await db.from("store_settings").select("support_email").single();
  const invoice = o.documents.find((d) => d.kind === "invoice");
  const paid = o.is_test ? " It was paid in test mode: no money was taken, and nothing will be sent." : o.payment_status === "paid" ? ` We have received your payment of ${rupees(o.total_paise)}${o.payments[0]?.reference ? ` (Razorpay reference ${o.payments[0].reference})` : ""}.` : ` Please keep ${rupees(o.total_paise)} ready to pay on delivery.`;
  if (o.kind === "membership") {
    const { data: m } = await db.from("memberships").select("member_no, membership_terms(order_id, starts_on, ends_on)").eq("user_id", o.user_id).maybeSingle();
    const t = m?.membership_terms.find((x) => x.order_id === id);
    return sendEmail({
      kind: "club-welcome", to: o.email, replyTo: store?.support_email || SUPPORT_EMAIL, key: `order-${id}`, subject: "Welcome to the MIDNATURE Harvest Club",
      text: `Hello ${o.shipping_address.full_name},\n\nYou're a member of the MIDNATURE Harvest Club.${o.is_test ? " This was a test payment: no money was taken." : ` We have received your payment of ${rupees(o.total_paise)}.`}\n\nMember ID: ${m?.member_no ?? ""}${t ? `\nFrom ${date(t.starts_on)} to ${date(t.ends_on)}` : ""}\n\nYour card, benefits and honey box:\n${siteUrl()}/account/club\n\nYour member price comes off by itself whenever you shop signed in. We won't charge you again: renewing is always your choice.${invoice ? `\n\nYour bill ${invoice.number}:\n${siteUrl()}/order/${id}?k=${billPass(id, 24 * 60)}` : ""}\n\nMIDNATURE`,
    });
  }
  return sendEmail({
    kind: "order",
    to: o.email, replyTo: store?.support_email || SUPPORT_EMAIL, key: `order-${id}`, subject: `Order ${o.order_number} is confirmed`,
    text: `Hello ${o.shipping_address.full_name},\n\nThank you for your order.${paid}\n\nOrder ${o.order_number}\n${o.order_items.map((i) => `${i.quantity} x ${i.product_name}, ${i.variant_label}`).join("\n")}\nTotal ${rupees(o.total_paise)}\n\n${invoice ? `Your invoice ${invoice.number}, to print or download:\n` : "Your order:\n"}${siteUrl()}/order/${id}?k=${billPass(id, 24 * 60)}\nThis link opens your bill, so share it only with people who may see it. It works for 60 days.\n\nTrack the order any time with its number and your phone number:\n${siteUrl()}/track\n\nMIDNATURE`,
  });
}

const WORDS: Record<string, { subject: string; text: string }> = {
  shipped: { subject: "is on its way", text: "Good news: your parcel is with the courier." },
  out_for_delivery: { subject: "is out for delivery", text: "Your parcel is out for delivery and should reach you today." },
  delivered: { subject: "has been delivered", text: "Your parcel has been delivered. We hope you enjoy it.\n\nIf anything isn't right, reply to this email and we'll help." },
  cancelled: { subject: "has been cancelled", text: "Your order has been cancelled." },
  payment: { subject: "is paid", text: "We have received your payment. Thank you." },
};
export const statusEmails = (status: string) => status in WORDS;

/** News about an order: shipped, out for delivery, delivered, cancelled or paid. Each is sent once, whoever or whatever changed the order. */
export async function sendStatusEmail(id: string, kind: string) {
  const w = WORDS[kind];
  if (!w || !emailReady()) return false;
  const db = serviceClient();
  const { data: o } = await db.from("orders").select("order_number, email, status, total_paise, payment_status, refunded_paise, cancel_reason, courier, tracking_number, tracking_url, estimated_delivery_on, shipping_address").eq("id", id).maybeSingle();
  if (!o || (kind !== "payment" && o.status !== kind)) return false;
  const { data: first } = await db.rpc("hit_rate_limit", { p_key: `order-email:${id}:${kind}`, p_max: 1, p_window_seconds: 365 * 86400 });
  if (first !== true) return false;
  const { data: store } = await db.from("store_settings").select("support_email").single();
  const parcel = ["shipped", "out_for_delivery"].includes(kind) && [o.courier && `Courier: ${o.courier}`, o.tracking_number && `Tracking number: ${o.tracking_number}`, o.estimated_delivery_on && `Expected by ${date(o.estimated_delivery_on)}`, o.tracking_url && `Follow it here: ${o.tracking_url}`].filter(Boolean).join("\n");
  const money = kind === "cancelled" && ["paid", "partially_refunded"].includes(o.payment_status) && o.refunded_paise < o.total_paise ? "You had already paid, so a refund follows. We'll email you when it has been sent." : kind === "payment" ? `Amount: ${rupees(o.total_paise)}` : "";
  return sendEmail({
    kind: `order-${kind.replace(/_/g, "-")}`, to: o.email, replyTo: store?.support_email || SUPPORT_EMAIL, key: `order-${id}-${kind}`, subject: `Order ${o.order_number} ${w.subject}`,
    text: [`Hello ${o.shipping_address.full_name},`, w.text, parcel, money, `Your order:\n${siteUrl()}/order/${id}?k=${billPass(id, 24 * 60)}`, "MIDNATURE"].filter(Boolean).join("\n\n"),
  });
}

/** Sent when a refund has gone through, once for each refund. */
export async function sendRefundEmail(refund: string) {
  if (!emailReady()) return false;
  const db = serviceClient();
  const { data: r } = await db.from("refunds").select("amount_paise, method, status, reference, order:orders(id, order_number, email, shipping_address)").eq("id", refund).maybeSingle();
  const o = r?.order as unknown as { id: string; order_number: string; email: string; shipping_address: { full_name: string } } | undefined;
  if (!r || !o || r.status !== "completed") return false;
  const { data: first } = await db.rpc("hit_rate_limit", { p_key: `refund-email:${refund}`, p_max: 1, p_window_seconds: 365 * 86400 });
  if (first !== true) return false;
  return sendEmail({ kind: "order-refund", to: o.email, replyTo: SUPPORT_EMAIL, key: `refund-${refund}`, subject: `Refund for order ${o.order_number}`, text: `Hello ${o.shipping_address.full_name},\n\nWe have refunded ${rupees(r.amount_paise)} for order ${o.order_number}.${r.method === "razorpay" ? " It goes back to the card, bank account or UPI you paid with. Banks usually take a few working days to show it." : ""}${r.reference ? `\nReference: ${r.reference}` : ""}\n\nMIDNATURE` });
}
