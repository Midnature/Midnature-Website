import { z } from "zod";
import { settlePayment } from "@/lib/payments";
import { signatureMatches } from "@/lib/razorpay";

const body = z.object({ razorpay_order_id: z.string().max(60), razorpay_payment_id: z.string().max(60), razorpay_signature: z.string().max(200) });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: signature } = parsed.data;
  if (!signatureMatches(`${order}|${payment}`, signature, process.env.RAZORPAY_KEY_SECRET)) return Response.json({ error: "Payment could not be verified" }, { status: 400 });
  try {
    return Response.json({ status: await settlePayment(payment, order) });
  } catch (e) {
    // The webhook will settle it; the order page shows the true state either way.
    console.error("Payment check failed", e);
    return Response.json({ status: "pending" }, { status: 202 });
  }
}
