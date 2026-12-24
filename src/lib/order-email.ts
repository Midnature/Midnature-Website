import "server-only";
import { emailReady, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { rupees } from "@/lib/format";
import { billPass } from "@/lib/order-access";
import { orderingAllowedHere } from "@/lib/ordering";
import { serviceClient } from "@/lib/supabase/service";

/** The confirmation, with a link to the bill. Sent once an order is confirmed, from what the database holds.
    Says nothing and returns false when ordering is locked or no email service is connected. */
export async function sendOrderEmail(id: string) {
  if (!orderingAllowedHere() || !emailReady()) return false;
  const db = serviceClient();
  const { data: o } = await db.from("orders").select("order_number, email, status, total_paise, shipping_address, order_items(product_name, variant_label, quantity), documents(number, kind)").eq("id", id).maybeSingle();
  if (!o || o.status !== "confirmed") return false;
  const { data: first } = await db.rpc("hit_rate_limit", { p_key: `order-email:${id}`, p_max: 1, p_window_seconds: 365 * 86400 });
  if (first !== true) return false; // the payment page and the webhook both end up here
  const { data: store } = await db.from("store_settings").select("support_email").single();
  const invoice = o.documents.find((d) => d.kind === "invoice");
  return sendEmail({
    kind: "order",
    to: o.email, replyTo: store?.support_email, key: `order-${id}`, subject: `Order ${o.order_number} is confirmed`,
    text: `Hello ${o.shipping_address.full_name},\n\nThank you for your order.\n\nOrder ${o.order_number}\n${o.order_items.map((i) => `${i.quantity} x ${i.product_name}, ${i.variant_label}`).join("\n")}\nTotal ${rupees(o.total_paise)}\n\n${invoice ? `Your invoice ${invoice.number}, to print or download:\n` : "Your order:\n"}${siteUrl()}/order/${id}?k=${billPass(id, 24 * 60)}\nThis link opens your bill, so share it only with people who may see it. It works for 60 days.\n\nTrack the order any time with its number and your phone number:\n${siteUrl()}/track\n\nMIDNATURE`,
  });
}
