import "server-only";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { emailReady, sendEmails, type Message } from "@/lib/email";
import { button, esc, facts, isPaid, link, notice, orderDetails, orderText, para, parcelFacts, payWords, shell, type MailOrder } from "@/lib/email-design";
import { siteUrl } from "@/lib/env";
import { date, dateTime, method, rupees } from "@/lib/format";
import { billPass } from "@/lib/order-access";
import { orderingAllowedHere } from "@/lib/ordering";
import { serviceClient } from "@/lib/supabase/service";

/* Every email about an order. Each is written from what the database holds at that moment, never from what a browser or a
   webhook claims, and each has a key, so it goes out once however often its event is repeated (see claim_emails). */
type Bill = { kind: string; number: string };
export type Loaded = MailOrder & { user_id: string | null; documents: Bill[]; cancel_reason: string | null };
const FIELDS = "id, kind, user_id, order_number, status, email, phone, created_at, is_test, payment_method, payment_status, subtotal_paise, discount_paise, coupon_code, club_offer, shipping_paise, tax_paise, gst_applied, prices_include_gst, total_paise, refunded_paise, cancel_reason, courier, tracking_number, tracking_url, estimated_delivery_on, shipping_address, order_items(product_name, variant_label, quantity, unit_price_paise, image_url), payments(method, reference, amount_paise, received_at), documents(number, kind)";
async function load(id: string) {
  const db = serviceClient();
  const [{ data, error }, { data: store }] = await Promise.all([db.from("orders").select(FIELDS).eq("id", id).maybeSingle(), db.from("store_settings").select("support_email").single()]);
  if (error) console.error("Order not read for its email", error.message);
  return { o: data as unknown as Loaded | null, reply: store?.support_email || SUPPORT_EMAIL };
}
const bill = (o: Loaded) => `${siteUrl()}/order/${o.id}?k=${billPass(o.id, 24 * 60)}`;
const hello = (o: Loaded) => `Hello ${o.shipping_address.full_name},`;
const TEST = "This is a test order. No money was taken and nothing will be sent.";
const testNote = (o: Loaded) => (o.is_test ? notice(`<strong>Test order.</strong> No money was taken and nothing will be sent.`) : "");
const subject = (o: Loaded, s: string) => (o.is_test ? `[Test] ${s}` : s);

/** One customer email about an order: words on top, then whatever details it needs. */
function toCustomer(o: Loaded, reply: string, m: { what: string; kind: string; subject: string; title: string; lines: string[]; facts?: [string, string][]; action?: [string, string]; details?: boolean; after?: string[] }): Message {
  const b = o.documents.find((d) => d.kind === "invoice"), open = bill(o);
  const action = m.action ?? [open, b ? "View your order and bill" : "View your order"];
  const foot = `This link opens your bill, so share it only with people who may see it. It works for 60 days.`;
  return {
    kind: m.kind, order: o.id, key: `order:${o.id}:${m.what}`, to: o.email, replyTo: reply, subject: subject(o, m.subject),
    html: shell({ title: m.title, preview: m.lines[0], body: testNote(o) + para(esc(hello(o))) + m.lines.map((l) => para(esc(l))).join("") + facts([["Order", esc(o.order_number)], ...(m.facts ?? [])]) + button(...action)
      + (m.action ? para(link(open, "View your order")) : "") + (m.details === false ? "" : orderDetails(o, siteUrl())) + (m.after ?? []).map((l) => para(esc(l))).join("")
      + para(`<span style="font-size:13px;color:#5b6b62">${foot} You can also ${link(`${siteUrl()}/track`, "track the order")} with its number and your phone number.</span>`) }),
    text: [hello(o), o.is_test && TEST, ...m.lines, m.facts?.map(([k, v]) => `${k}: ${v.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")}`).join("\n"), m.action && `${m.action[1]}:\n${m.action[0]}`, m.details === false ? `Order ${o.order_number}` : orderText(o), ...(m.after ?? []), `Your order${b ? ` and bill ${b.number}` : ""}:\n${open}\n${foot}`, `Track it with your order number and phone number:\n${siteUrl()}/track`, "MIDNATURE"].filter(Boolean).join("\n\n"),
  };
}

const confirmation = (o: Loaded, reply: string) => toCustomer(o, reply, {
  what: "confirmed", kind: "order", subject: `Order ${o.order_number} is confirmed`, title: "Thank you for your order",
  lines: [isPaid(o) ? "Your order is confirmed. We'll write again when it is on its way." : `Your order is confirmed. Please keep ${rupees(o.total_paise)} ready to pay on delivery.`],
});
/** Only from a payment on record, which only Razorpay's own answer or an admin's entry can make. */
const receipt = (o: Loaded, reply: string) => {
  const p = o.payments[0];
  return toCustomer(o, reply, {
    what: "payment", kind: "order-payment", subject: o.is_test ? `Test payment for order ${o.order_number}` : `We received your payment for order ${o.order_number}`, title: o.is_test ? "Test payment" : "Payment received",
    lines: [o.is_test ? `A test payment of ${rupees(p.amount_paise)} went through. No money was taken.` : `We have received your payment of ${rupees(p.amount_paise)}. Thank you.`,
      ...(o.status === "on_hold" ? ["Your payment reached us late, and we are checking that everything is still in stock. We'll write to you soon, to confirm the order or to refund you."] : [])],
    facts: [["Amount", rupees(p.amount_paise)], ["Paid with", esc(method(p.method))], ...(p.reference ? [["Reference", esc(p.reference)] as [string, string]] : []), ["Date", dateTime(p.received_at)]],
  });
};
/** To us, for every order. Replying writes to the customer. */
const alertUs = (o: Loaded): Message => {
  const club = o.kind === "membership", a = `${siteUrl()}/admin/orders/${o.id}`, held = o.status === "on_hold";
  const say = club ? "Someone joined the Harvest Club." : held ? "A payment arrived after the stock was released. Check the stock, then confirm or refund the order." : `${o.order_items.reduce((n, i) => n + i.quantity, 0)} to pack. Nothing is sent until you book it.`;
  return {
    kind: "admin-order", order: o.id, key: `order:${o.id}:admin`, to: SUPPORT_EMAIL, replyTo: o.email, subject: subject(o, `${club ? "New member" : held ? "Paid, needs a decision" : "New order"} ${o.order_number}, ${rupees(o.total_paise)}`),
    html: shell({ title: club ? "New Harvest Club member" : held ? "This order needs you" : "New order", preview: `${o.shipping_address.full_name}, ${rupees(o.total_paise)}, ${payWords(o)}`, body: testNote(o) + para(esc(say))
      + facts([["Order", esc(o.order_number)], ["Placed", dateTime(o.created_at)], ["Payment", esc(payWords(o))], ...(o.payments[0]?.reference ? [["Reference", esc(o.payments[0].reference)] as [string, string]] : []), ["Customer", esc(o.shipping_address.full_name)], ["Phone", esc(o.phone)], ["Email", esc(o.email)]])
      + button(a, "Open it in the admin") + orderDetails(o, siteUrl()) }),
    text: [o.is_test && TEST, say, `Customer: ${o.shipping_address.full_name}, ${o.phone}, ${o.email}`, orderText(o), `Open it in the admin:\n${a}`].filter(Boolean).join("\n\n"),
  };
};
async function welcome(o: Loaded, reply: string) {
  const { data: m } = await serviceClient().from("memberships").select("member_no, membership_terms(order_id, starts_on, ends_on)").eq("user_id", o.user_id!).maybeSingle();
  const t = m?.membership_terms.find((x) => x.order_id === o.id);
  return toCustomer(o, reply, {
    what: "confirmed", kind: "club-welcome", subject: "Welcome to the MIDNATURE Harvest Club", title: "Welcome to the Harvest Club",
    lines: [`You're a member of the MIDNATURE Harvest Club.${!isPaid(o) || o.is_test ? "" : ` We have received your payment of ${rupees(o.total_paise)}.`}`, "Your member price comes off by itself whenever you shop signed in."],
    facts: [...(m ? [["Member ID", esc(m.member_no)] as [string, string]] : []), ...(t ? [["Membership", `${date(t.starts_on)} to ${date(t.ends_on)}`] as [string, string]] : [])],
    action: [`${siteUrl()}/account/club`, "Open my club page"], after: ["We won't charge you again: renewing is always your choice."],
  });
}

const DEAD = ["pending_payment", "expired", "cancelled"];
/** After an order is confirmed or paid: the confirmation, the payment receipt and a note to us, together.
    Called by the payment page, the webhook and the nightly job; whichever comes first sends. Never throws. */
export async function sendOrderEmail(id: string) {
  if (!orderingAllowedHere() || !emailReady()) return false;
  try {
    const { o, reply } = await load(id);
    if (!o || DEAD.includes(o.status)) return false;
    const mails = o.kind === "membership" ? [await welcome(o, reply)] : [...(o.status === "on_hold" ? [] : [confirmation(o, reply)]), ...(isPaid(o) && o.payment_status === "paid" ? [receipt(o, reply)] : [])];
    return (await sendEmails([...mails, alertUs(o)])).some(Boolean);
  } catch (e) { console.error("Order emails not sent", id, e); return false; }
}

const WORDS: Record<string, { subject: string; title: string; text: string; after?: string }> = {
  processing: { subject: "is being prepared", title: "We're preparing your order", text: "Your order is being prepared. We'll write again when it is on its way." },
  packed: { subject: "is packed", title: "Your order is packed", text: "Your order is packed and waiting for the courier. We'll write again when it is on its way." },
  shipped: { subject: "is on its way", title: "Your order is on its way", text: "Good news: your parcel is with the courier." },
  out_for_delivery: { subject: "is out for delivery", title: "Out for delivery", text: "Your parcel is out for delivery and should reach you today." },
  delivered: { subject: "has been delivered", title: "Your order has been delivered", text: "Your parcel has been delivered. We hope you enjoy it.", after: "If anything isn't right, reply to this email and we'll help." },
  returned: { subject: "has been returned", title: "Your return has reached us", text: "We have marked your order as returned. If a refund is due, we'll email you when it has been sent." },
  cancelled: { subject: "has been cancelled", title: "Your order has been cancelled", text: "Your order has been cancelled." },
};
export const statusEmails = (status: string) => status in WORDS || status === "confirmed";

function statusMail(o: Loaded, reply: string, status: string) {
  const w = WORDS[status], moving = ["shipped", "out_for_delivery"].includes(status);
  const refund = status === "cancelled" && !o.is_test && ["paid", "partially_refunded"].includes(o.payment_status) && o.refunded_paise < o.total_paise;
  const url = moving && o.tracking_url && /^https?:\/\//.test(o.tracking_url) ? o.tracking_url : null;
  return toCustomer(o, reply, {
    what: status, kind: `order-${status.replace(/_/g, "-")}`, subject: `Order ${o.order_number} ${w.subject}`, title: w.title,
    lines: [w.text, ...(refund ? ["You had already paid, so a refund follows. We'll email you when it has been sent."] : [])],
    facts: moving ? parcelFacts(o) : status === "delivered" && o.tracking_number ? parcelFacts(o).filter(([k]) => k !== "Expected by") : [],
    action: url ? [url, "Track your parcel"] : undefined, after: w.after ? [w.after] : undefined,
  });
}

/** News about an order, once for each status, whoever or whatever changed it. "payment" is a payment an admin recorded.
    Sent only if the order really is in that state now. Never throws. */
export async function sendStatusEmail(id: string, kind: string) {
  if (kind === "confirmed") return sendOrderEmail(id);
  if (!emailReady() || (kind !== "payment" && !(kind in WORDS))) return false;
  try {
    const { o, reply } = await load(id);
    if (!o || (kind === "payment" ? !isPaid(o) || o.payment_status !== "paid" : o.status !== kind)) return false;
    return (await sendEmails([kind === "payment" ? receipt(o, reply) : statusMail(o, reply, kind)]))[0];
  } catch (e) { console.error("Status email not sent", id, kind, e); return false; }
}

/** Sent when a refund has gone through, once for each refund. Never throws. */
export async function sendRefundEmail(refund: string) {
  if (!emailReady()) return false;
  try {
    const { data: r } = await serviceClient().from("refunds").select("order_id, amount_paise, method, status, reference").eq("id", refund).maybeSingle();
    if (!r || r.status !== "completed") return false;
    const { o, reply } = await load(r.order_id);
    if (!o) return false;
    const m = toCustomer(o, reply, {
      what: "refund", kind: "order-refund", subject: `Refund for order ${o.order_number}`, title: "Your refund has been sent", details: false,
      lines: [`We have refunded ${rupees(r.amount_paise)} for order ${o.order_number}.${r.method === "razorpay" && !o.is_test ? " It goes back to the card, bank account or UPI you paid with. Banks usually take a few working days to show it." : ""}`],
      facts: [["Amount", rupees(r.amount_paise)], ...(r.reference ? [["Reference", esc(r.reference)] as [string, string]] : [])],
    });
    return (await sendEmails([{ ...m, key: `refund:${refund}` }]))[0];
  } catch (e) { console.error("Refund email not sent", refund, e); return false; }
}

/** The nightly second chance for order emails that failed or never started. Few at a time: Cloudflare's free plan allows 50 calls a run. */
export async function sendOwedEmails(limit: number) {
  if (!emailReady()) return 0;
  const { data, error } = await serviceClient().rpc("emails_owed", { p_limit: limit });
  if (error) { console.error("Owed emails not read", error.message); return 0; }
  const seen = new Set<string>();
  for (const key of (data ?? []) as string[]) {
    const [what, id, status] = key.split(":");
    const job = what === "refund" ? key : ["confirmed", "admin", "payment"].includes(status) ? `order:${id}` : key;
    if (seen.has(job)) continue;
    seen.add(job);
    await (what === "refund" ? sendRefundEmail(id) : job !== key ? sendOrderEmail(id) : sendStatusEmail(id, status));
  }
  return seen.size;
}

/** One of each, about an order that doesn't exist, so an admin can see how they look. Every one says it is a sample. */
export function sampleEmails(to: string): Message[] {
  const now = new Date().toISOString();
  const o: Loaded = {
    id: "00000000-0000-0000-0000-000000000000", kind: "shop", user_id: null, order_number: "SAMPLE-0001", status: "confirmed", email: to, phone: "9800000000", created_at: now, is_test: false, payment_method: "razorpay", payment_status: "paid",
    subtotal_paise: 128700, discount_paise: 12870, coupon_code: "SAMPLE10", club_offer: null, shipping_paise: 0, tax_paise: 0, gst_applied: false, prices_include_gst: true, total_paise: 115830, refunded_paise: 0, cancel_reason: null,
    courier: "Sample Courier", tracking_number: "SAMPLE123456", tracking_url: `${siteUrl()}/track`, estimated_delivery_on: new Date(Date.now() + 4 * 86400e3).toISOString().slice(0, 10),
    shipping_address: { full_name: "Sample Customer", phone: "9800000000", line1: "12 Example Street", line2: "Near the park", city: "Kochi", state: "Kerala", pincode: "682001" },
    order_items: [{ product_name: "Kashmiri Acacia Honey", variant_label: "250 g", quantity: 2, unit_price_paise: 39900, image_url: "/images/acacia.jpg" }, { product_name: "Sidr Honey", variant_label: "150 g", quantity: 1, unit_price_paise: 48900, image_url: "/images/sidr.jpg" }],
    payments: [{ method: "razorpay", reference: "pay_SAMPLE", amount_paise: 115830, received_at: now }], documents: [],
  };
  const note = "Sample from Admin > Settings. This order doesn't exist and no payment was made.";
  return [confirmation(o, SUPPORT_EMAIL), receipt(o, SUPPORT_EMAIL), alertUs(o), ...["processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"].map((s) => statusMail({ ...o, status: s }, SUPPORT_EMAIL, s))]
    .map((m) => ({ ...m, kind: "sample", key: undefined, order: undefined, to, replyTo: SUPPORT_EMAIL, subject: `[Sample] ${m.subject}`, text: `${note}\n\n${m.text}`, html: m.html!.replace("</h1>", `</h1>${notice(`<strong>Sample.</strong> This order doesn&#39;t exist and no payment was made.`)}`) }));
}
