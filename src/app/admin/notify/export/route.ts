import { requireAdmin } from "@/lib/auth";
import { alertRows, type AlertQuery } from "@/lib/alerts";
import { dateTime } from "@/lib/format";
import type { FileSpec } from "@/lib/pdf/make";

/** The list as filtered on the page, for Excel or CSV. */
export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = Object.fromEntries(new URL(request.url).searchParams) as AlertQuery & { format?: string };
  const { rows } = await alertRows(db, q, 0, 5000);
  return Response.json({ make: "table", title: "Notify Me subscribers", period: dateTime(new Date()), format: q.format === "csv" ? "csv" : "xlsx", table: {
    name: "Subscribers", columns: [{ key: "email", head: "Email", width: 34 }, { key: "phone", head: "Phone", width: 14 }, { key: "product", head: "Product", width: 34 }, { key: "asked", head: "Asked on", width: 22 }, { key: "told", head: "Emailed on", width: 22 }],
    rows: rows.map((r) => ({ email: r.email, phone: r.phone, product: r.product.name, asked: dateTime(r.created_at), told: r.notified_at ? dateTime(r.notified_at) : "" })) } } satisfies FileSpec, { headers: { "cache-control": "private, no-store" } });
}
