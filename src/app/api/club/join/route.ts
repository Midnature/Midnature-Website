import { z } from "zod";
import { getUser } from "@/lib/auth";
import { canPayOnline, firstIssue } from "@/lib/checkout";
import { orderingAllowedHere, orderingClosed, orderingOpen } from "@/lib/ordering";
import { createRazorpayOrder, razorpayMode } from "@/lib/razorpay";
import { withinLimit } from "@/lib/server-utils";
import { stateName } from "@/lib/states";
import { serviceClient } from "@/lib/supabase/service";

const body = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(60, "Keep the name under 60 characters"), phone: z.string().max(20), state_code: z.string().refine((v) => stateName(v), "Choose your state"),
  birth_month: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(12).nullable()), expected: z.number().int(),
});
const phoneRule = z.string().transform((v) => v.replace(/\D/g, "").replace(/^(?:0|91)(?=\d{10}$)/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number"));

/** Opens a membership checkout. It only makes an unpaid order: the membership starts when Razorpay's payment has been verified. */
export async function POST(request: Request) {
  if (!orderingAllowedHere()) return orderingClosed();
  const user = await getUser();
  if (!user?.email) return Response.json({ error: "Sign in to join the club" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const d = parsed.data, phone = phoneRule.safeParse(d.phone);
  if (!phone.success) return Response.json({ error: firstIssue(phone.error) }, { status: 400 });
  if (!(await canPayOnline())) return Response.json({ error: "Online payment isn't available yet" }, { status: 503 });
  try {
    if (!(await withinLimit("club", 12, 3600))) return Response.json({ error: "Too many tries. Wait a while and try again." }, { status: 429 });
    if (!(await orderingOpen())) return orderingClosed();
    const db = serviceClient();
    const { data: o, error } = await db.rpc("begin_membership", { p_user: user.id, p_email: user.email, p_name: d.full_name, p_phone: phone.data, p_state_code: d.state_code, p_state: stateName(d.state_code), p_birth_month: d.birth_month, p_expected: d.expected, p_test: razorpayMode() === "test" });
    if (error) {
      if (error.hint === "ordering_closed") return orderingClosed();
      if (error.code === "P0001") return Response.json({ error: error.message }, { status: 409 });
      throw new Error(error.message);
    }
    let rz: string | undefined = o.razorpay_order_id;
    if (!rz) {
      rz = (await createRazorpayOrder(o.total, o.order_number)).id;
      const { error: attach } = await db.rpc("attach_razorpay_order", { p_order: o.id, p_razorpay_order: rz });
      if (attach) throw new Error(attach.message);
    }
    return Response.json({ id: o.id, key: process.env.RAZORPAY_KEY_ID, order_id: rz, amount: o.total });
  } catch (e) {
    console.error("Membership checkout failed", e);
    return Response.json({ error: "We couldn't start the payment. Nothing was charged. Try again in a moment." }, { status: 502 });
  }
}
