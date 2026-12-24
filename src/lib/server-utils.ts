import "server-only";
import { headers } from "next/headers";
import { serviceClient } from "@/lib/supabase/service";

export async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? "local"; // set by Cloudflare, and visitors can't fake it
}

/** True while the visitor is under the limit. */
export async function withinLimit(what: string, max: number, seconds: number) {
  const { data, error } = await serviceClient().rpc("hit_rate_limit", { p_key: `${what}:${await clientIp()}`, p_max: max, p_window_seconds: seconds });
  if (error) throw new Error(error.message);
  return data === true;
}

export type FormState = { ok?: string; error?: string; at?: number } | null;

/** Database rules raise plain-language messages; anything else gets a readable equivalent. */
export function dbMessage(error: { code?: string; message: string }): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "You don't have permission to do that.";
  if (error.code === "23505") {
    if (/slug/.test(error.message)) return "Another item already uses that web address.";
    if (/sku/.test(error.message)) return "Another size already uses that SKU.";
    if (/code/.test(error.message)) return "That code already exists.";
    return "That already exists.";
  }
  if (error.code === "23503") return "This is still in use, so it can't be deleted.";
  if (/selling_price_within_mrp/.test(error.message)) return "The selling price can't be higher than the MRP.";
  if (/discount_within_price/.test(error.message)) return "The discount must leave a price above zero.";
  if (/gst_details_complete/.test(error.message)) return "To turn GST on, fill in the business address, state, GSTIN (matching that state) and a default rate.";
  if (/gstin/.test(error.message)) return "That GSTIN isn't in the right format.";
  if (error.code === "23514") return "One of the values isn't allowed. Check the form and try again.";
  console.error("Database error", error);
  return "That didn't save. Try again, and check the server log if it keeps happening.";
}
