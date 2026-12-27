import { razorpayMode } from "@/lib/razorpay";
import { getUser } from "@/lib/auth";
import { checkoutSchema, fieldErrors, quote } from "@/lib/checkout";
import { orderingOpen } from "@/lib/ordering";
import { withinLimit } from "@/lib/server-utils";

/** Checks every detail and prices the cart again for the review screen. It only reads: no order, no hold on stock. */
export async function POST(request: Request) {
  const parsed = checkoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json(fieldErrors(parsed.error), { status: 400 });
  const { items, coupon, email, address, instructions, gstin, business } = parsed.data;
  try {
    if (!(await withinLimit("review", 40, 600))) return Response.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
    const user = await getUser();
    const mail = user?.email ?? email;
    const [q, open] = await Promise.all([quote(items, coupon ?? null, { user: user?.id, email: mail, phone: address.phone, state: address.state_code }), orderingOpen()]);
    if (!q.lines.length) return Response.json({ error: "Nothing in your cart is on sale any more.", fields: {} }, { status: 409 });
    return Response.json({
      quote: q, open, methods: { online: open && q.online_enabled, cod: open && q.cod_enabled, test: razorpayMode() === "test" },
      customer: { ...address, email: mail, instructions, gstin: q.gst ? gstin : null, business: q.gst ? business : null },
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (e) {
    console.error("Checkout review failed", e);
    return Response.json({ error: "We couldn't check your details. Try again in a moment." }, { status: 500 });
  }
}
