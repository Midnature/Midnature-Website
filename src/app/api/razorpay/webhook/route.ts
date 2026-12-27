import { after } from "next/server";
import { sendRefundEmail } from "@/lib/order-email";
import { settlePayment } from "@/lib/payments";
import { signatureMatches } from "@/lib/razorpay";
import { serviceClient } from "@/lib/supabase/service";

/** Razorpay calls this even if the customer closes the page, so no paid order is missed. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!signatureMatches(raw, request.headers.get("x-razorpay-signature"), process.env.RAZORPAY_WEBHOOK_SECRET)) return new Response("Invalid signature", { status: 401 });
  const event = JSON.parse(raw);
  const db = serviceClient();
  try {
    const payment = event.payload?.payment?.entity;
    if (["payment.captured", "payment.authorized", "order.paid"].includes(event.event) && payment?.order_id) {
      const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("razorpay_order_id", payment.order_id);
      if (count) await settlePayment(payment.id); // other payments on the same Razorpay account aren't ours
    }
    const refund = event.payload?.refund?.entity;
    const refundId = refund?.notes?.refund_id;
    if (refundId && event.event === "refund.processed") {
      const { error } = await db.rpc("finish_refund", { p_refund: refundId, p_reference: refund.id });
      if (error) throw new Error(error.message);
      after(() => sendRefundEmail(refundId));
    }
    if (refundId && event.event === "refund.failed") {
      const { error } = await db.rpc("fail_refund", { p_refund: refundId, p_message: "Razorpay couldn't complete the refund" });
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    console.error("Webhook failed", event.event, e);
    return new Response("Try again", { status: 500 }); // Razorpay retries
  }
  return new Response("ok");
}
