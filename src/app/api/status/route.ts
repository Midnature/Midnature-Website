import { emailReady } from "@/lib/email";
import { orderingOpen } from "@/lib/ordering";
import { razorpayMode } from "@/lib/razorpay";
import { shiprocketReady } from "@/lib/shiprocket";

/** What is switched on at this address, for checking a deployment from outside. On or off only: never a key or a value. */
export async function GET() {
  return Response.json(
    { ordering: await orderingOpen(), payments: razorpayMode() ?? "off", payment_webhook: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET), email: emailReady(), courier: shiprocketReady() },
    { headers: { "cache-control": "private, no-store" } },
  );
}
