import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, dateTime, method } from "@/lib/format";
import { must } from "@/lib/must";
import type { OfflineBill } from "@/lib/offline";
import type { FileSpec } from "@/lib/pdf/make";

export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = Object.fromEntries(new URL(request.url).searchParams), r = range(q, "year");
  const bills = must(await db.from("offline_bills").select("*").gte("issued_at", `${r.from}T00:00:00+05:30`).lte("issued_at", `${r.to}T23:59:59.999+05:30`).order("issued_at").limit(5000)) as OfflineBill[];
  return Response.json({ make: "table", title: "Offline bills", period: `${date(r.from)} to ${date(r.to)}`, format: q.format === "csv" ? "csv" : "xlsx", table: { name: "Offline bills", note: "Cancelled bills are listed with no amounts. These are not part of online orders or their reports.",
    columns: [{ key: "number", head: "Bill", width: 18 }, { key: "at", head: "Date", width: 22 }, { key: "name", head: "Customer", width: 26 }, { key: "phone", head: "Phone", width: 14 }, { key: "status", head: "Status", width: 12 }, { key: "paid", head: "Payment", width: 18 }, { key: "taxable", head: "Before GST", type: "money", width: 15, sum: true }, { key: "tax", head: "GST", type: "money", width: 13, sum: true }, { key: "total", head: "Total", type: "money", width: 15, sum: true }],
    rows: bills.map((b) => { const on = b.status === "issued"; return { number: b.number, at: dateTime(b.issued_at), name: b.customer_name, phone: b.customer_phone, status: on ? "Issued" : "Cancelled", paid: on ? (b.payment_status === "paid" ? method(b.payment_method) : "Unpaid") : "", taxable: on ? b.total_paise - b.tax_paise : 0, tax: on ? b.tax_paise : 0, total: on ? b.total_paise : 0 }; }) } } satisfies FileSpec, { headers: { "cache-control": "private, no-store" } });
}
