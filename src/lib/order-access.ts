import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getUser } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/service";

/* A bill shows a name and address, so an order's address alone isn't enough to open it. These passes are signed by the
   server for one order and run out by themselves. They are given to: the browser that placed the order, someone who
   matched the number with the phone, and the link in the order email. */
const COOKIE = "mn_order";
function sign(order: string, until: number) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createHmac("sha256", key).update(`order-bill:${order}:${until}`).digest("base64url");
}
export function billPass(order: string, hours: number) {
  const until = Math.floor(Date.now() / 1000) + hours * 3600;
  return `${until}.${sign(order, until)}`;
}
export function passOpens(order: string, pass: string | null | undefined) {
  const m = /^(\d{10})\.([\w-]{43})$/.exec(pass ?? "");
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  const a = Buffer.from(m[2]), b = Buffer.from(sign(order, Number(m[1])));
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function rememberOrder(order: string) {
  (await cookies()).set(COOKIE, `${order}~${billPass(order, 24 * 30)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
}
/** May this visitor see the bill for this order? */
export async function mayOpenBill(order: { id: string; user_id: string | null }, pass?: string | null) {
  if (passOpens(order.id, pass)) return true;
  const [id, kept] = ((await cookies()).get(COOKIE)?.value ?? "").split("~");
  if (id === order.id && passOpens(order.id, kept)) return true;
  return Boolean(order.user_id && (await getUser())?.id === order.user_id);
}

/** A product can be reviewed from the moment its order is confirmed. The database has the same rule. Test orders can't be. */
export const canReview = (o: { kind: string; status: string; is_test: boolean }) => o.kind === "goods" && !o.is_test && ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"].includes(o.status);
/** What has been reviewed already. If it can't be read, the page around it still opens. */
export async function reviewedIn(order: string): Promise<string[] | null> {
  const { data, error } = await serviceClient().from("reviews").select("product_id").eq("order_id", order);
  if (error) console.error("Reviews of an order not read", error.message);
  return error ? null : data.map((r) => r.product_id as string);
}
