import "server-only";
import { z } from "zod";
import { stateName } from "@/lib/states";
import { serviceClient } from "@/lib/supabase/service";
import { isAdmin } from "@/lib/auth";
import { razorpayMode } from "@/lib/razorpay";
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

/** Everything a checkout sends. Prices are never among it. */
export const checkoutSchema = z.object({
  items: itemsSchema.min(1, "Your cart is empty"),
  coupon: z.string().max(40).nullish(),
  email: z.email("Enter a valid email address").max(200),
  address: addressSchema,
  instructions: z.string().max(300, "Keep delivery instructions under 300 characters").nullish().transform((v) => v?.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim() || null),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "That GSTIN isn't in the right format").nullish(),
  business: z.string().trim().max(160).nullish(),
});
/** Every problem at once, by field, so each can be shown beside its box. */
export function fieldErrors(e: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[String(i.path.at(-1) ?? "form")] ??= i.message;
  return { error: Object.keys(fields).length > 1 ? "A few details need another look." : firstIssue(e), fields };
}

export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the form and try again";

/** Real keys: everyone. Test keys take no money, so on the live site only an admin, signed in, can use them. */
export async function canPayOnline() {
  const mode = razorpayMode();
  return mode === "live" || (mode === "test" && (process.env.DEPLOYMENT !== "production" || (await isAdmin())));
}

export async function quote(items: z.infer<typeof itemsSchema>, coupon: string | null, who: { user?: string; email?: string; phone?: string; state?: string } = {}) {
  const { data, error } = await serviceClient().rpc("quote_cart", {
    p_items: items, p_coupon: coupon, p_user: who.user ?? null, p_email: who.email || null, p_phone: who.phone || null, p_state: who.state || null,
  });
  if (error) throw new Error(error.message);
  return { ...(data as Quote), online_enabled: await canPayOnline() };
}
