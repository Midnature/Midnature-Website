import "server-only";
import type { requireAdmin } from "@/lib/auth";

type Db = Awaited<ReturnType<typeof requireAdmin>>["supabase"];
export type AlertQuery = { q?: string; product?: string; state?: string };
export type Alert = { product_id: string; email: string; phone: string | null; created_at: string; notified_at: string | null; product: { name: string; status: string } };
export async function alertRows(db: Db, s: AlertQuery, from: number, size: number) {
  let q = db.from("product_alerts").select("product_id, email, phone, created_at, notified_at, product:products(name, status)", { count: "exact" });
  const term = s.q?.replace(/[^\p{L}\p{N}@.+_\- ]/gu, "").trim();
  if (term) q = q.or(["email", "phone"].map((c) => `${c}.ilike."%${term}%"`).join(","));
  if (s.product && /^[0-9a-f-]{36}$/.test(s.product)) q = q.eq("product_id", s.product);
  if (s.state === "waiting") q = q.is("notified_at", null);
  if (s.state === "told") q = q.not("notified_at", "is", null);
  if (s.state === "phone") q = q.not("phone", "is", null);
  const { data, count, error } = await q.order("created_at", { ascending: false }).range(from, from + size - 1);
  if (error) throw new Error(error.message);
  return { rows: data as unknown as Alert[], count: count ?? 0 };
}
