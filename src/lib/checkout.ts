import "server-only";
import { z } from "zod";
import { stateName } from "@/lib/states";
import { serviceClient } from "@/lib/supabase/service";
import { razorpayReady } from "@/lib/razorpay";
import type { Quote } from "@/lib/types";

export const itemsSchema = z.array(z.object({ variant_id: z.uuid(), quantity: z.number().int().min(1).max(20) })).max(40);

export const addressSchema = z
  .object({
    full_name: z.string().trim().min(2, "Enter the full name").max(120),
    phone: z.string().transform((v) => v.replace(/\D/g, "").replace(/^(?:0|91)(?=\d{10}$)/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number")),
    line1: z.string().trim().min(3, "Enter the address").max(200),
    line2: z.string().trim().max(200).nullish().transform((v) => v || null),
    city: z.string().trim().min(2, "Enter the city").max(80),
    state_code: z.string().refine((v) => stateName(v), "Choose the state"),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter the 6-digit PIN code"),
  })
  .transform((a) => ({ ...a, state: stateName(a.state_code)! }));

export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form and try again";

export async function quote(items: z.infer<typeof itemsSchema>, coupon: string | null, who: { user?: string; email?: string; phone?: string; state?: string } = {}) {
  const { data, error } = await serviceClient().rpc("quote_cart", {
    p_items: items, p_coupon: coupon, p_user: who.user ?? null, p_email: who.email || null, p_phone: who.phone || null, p_state: who.state || null,
  });
  if (error) throw new Error(error.message);
  return { ...(data as Quote), online_enabled: razorpayReady() };
}
