import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { addressSchema, firstIssue, itemsSchema } from "@/lib/checkout";
import { createRazorpayOrder, razorpayReady } from "@/lib/razorpay";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";

const body = z.object({
  items: itemsSchema.min(1, "Your cart is empty"),
  coupon: z.string().max(40).nullish(),
  email: z.email("Enter a valid email address").max(200),
  address: addressSchema,
  method: z.enum(["razorpay", "cod"]),
  expected_total: z.number().int(),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "That GSTIN isn't in the right format").nullish(),
  business: z.string().trim().max(160).nullish(),
});

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const d = parsed.data;
  if (d.method === "razorpay" && !razorpayReady()) return Response.json({ error: "Online payment isn't available yet" }, { status: 503 });
  try {
    if (!(await withinLimit("checkout", 12, 600))) return Response.json({ error: "Too many attempts. Wait a few minutes and try again." }, { status: 429 });
    const user = await getUser();
    const db = serviceClient();
    const { data: order, error } = await db.rpc("place_order", {
      p_items: d.items, p_coupon: d.coupon || null, p_user: user?.id ?? null, p_email: d.email, p_phone: d.address.phone, p_address: d.address,
      p_method: d.method, p_expected_total: d.expected_total, p_gstin: d.gstin || null, p_business: d.business || null,
    });
    if (error) {
      if (error.code === "P0001") return Response.json({ error: error.message }, { status: 409 });
      throw new Error(error.message);
    }
    revalidatePath("/", "layout"); // stock on shop pages
    if (d.method === "cod") return Response.json({ id: order.id });

    try {
      const rz = await createRazorpayOrder(order.total, order.order_number);
      const { error: attach } = await db.rpc("attach_razorpay_order", { p_order: order.id, p_razorpay_order: rz.id });
      if (attach) throw new Error(attach.message);
      return Response.json({ id: order.id, razorpay: { key: process.env.RAZORPAY_KEY_ID, order_id: rz.id, amount: order.total } });
    } catch (e) {
      console.error("Razorpay order failed", e);
      // Let the held stock go straight away.
      await db.from("orders").update({ expires_at: new Date(0).toISOString() }).eq("id", order.id);
      await db.rpc("expire_unpaid_orders");
      return Response.json({ error: "We couldn't start the payment. Nothing was charged. Try again in a moment." }, { status: 502 });
    }
  } catch (e) {
    console.error("Checkout failed", e);
    return Response.json({ error: "We couldn't place the order. Nothing was charged. Try again in a moment." }, { status: 500 });
  }
}
