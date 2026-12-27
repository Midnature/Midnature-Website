import "server-only";
import { after } from "next/server";
import { sendOrderEmail } from "@/lib/order-email";
import { capturePayment, getPayment } from "@/lib/razorpay";
import { serviceClient } from "@/lib/supabase/service";

/**
 * Asks Razorpay itself what happened to a payment and records it only if the money was captured.
 * Both the checkout page and the webhook end up here; repeating it is harmless.
 */
export async function settlePayment(paymentId: string, expectedOrder?: string) {
  let p = await getPayment(paymentId);
  if (expectedOrder && p.order_id !== expectedOrder) throw new Error("Payment belongs to a different order");
  if (p.currency !== "INR") throw new Error("Unexpected currency");
  if (p.status === "authorized") {
    try {
      p = await capturePayment(p.id, p.amount);
    } catch {
      p = await getPayment(p.id); // auto-capture may have got there first
    }
  }
  if (p.status !== "captured") return "pending";
  const { data, error } = await serviceClient().rpc("confirm_razorpay_payment", { p_razorpay_order: p.order_id, p_payment: p.id, p_amount: p.amount, p_fee: p.fee ?? 0 });
  if (error) throw new Error(error.message);
  // The payment is on record now. The emails look at the order again themselves, and each goes out once.
  after(async () => {
    const { data: o } = await serviceClient().from("orders").select("id").eq("razorpay_order_id", p.order_id).maybeSingle();
    if (o) await sendOrderEmail(o.id);
  });
  return data as string;
}
