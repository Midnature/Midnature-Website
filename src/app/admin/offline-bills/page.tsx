import { FileLink } from "@/components/file-link";
import { BulkDocs } from "@/components/admin/bulk-docs";
import { OrderTabs } from "@/components/admin/order-tabs";
import { Period } from "@/components/admin/period";
import Link from "@/components/link";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, method, rupees } from "@/lib/format";
import type { OfflineBill } from "@/lib/offline";

export const metadata = { title: "Offline Bill Management" };
type Q = { q?: string; status?: string; period?: string; from?: string; to?: string; page?: string };
export default async function OfflineBills({ searchParams }: { searchParams: Promise<Q> }) {
  const s = await searchParams, r = range(s, "year"), page = Math.max(1, Number(s.page) || 1), size = 50;
  const { supabase: db } = await requireAdmin();
  let q = db.from("offline_bills").select("id, number, status, customer_name, customer_phone, payment_method, payment_status, tax_paise, total_paise, issued_at", { count: "exact" });
  const term = s.q?.replace(/[^\p{L}\p{N}@.+/\- ]/gu, "").trim();
  if (term) q = q.or(["number", "customer_name", "customer_phone", "customer_email"].map((c) => `${c}.ilike."%${term}%"`).join(","));
  else q = q.gte("issued_at", `${r.from}T00:00:00+05:30`).lte("issued_at", `${r.to}T23:59:59.999+05:30`);
  if (s.status === "cancelled" || s.status === "issued") q = q.eq("status", s.status);
  if (s.status === "unpaid") q = q.eq("status", "issued").eq("payment_status", "unpaid");
  const { data, count, error } = await q.order("issued_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  if (error) throw new Error(error.message);
  const rows = data as unknown as OfflineBill[], live = rows.filter((b) => b.status === "issued");
  const link = (p: number) => "?" + new URLSearchParams(Object.entries({ ...s, page: String(p) }).filter(([, v]) => v) as [string, string][]);
  return (
    <>
      <PageHead title="Offline Bill Management">{(["xlsx", "csv"] as const).map((x) => <FileLink key={x} href={`/admin/offline-bills/export?${new URLSearchParams({ ...r, format: x })}`}>{x.toUpperCase()}</FileLink>)}<Link href="/admin/offline-bills/new" className="btn-main">New bill</Link></PageHead>
      <OrderTabs on="offline" />
      <div className="mb-4"><Period {...r} /></div>
      <form className="panel mb-4 grid grid-cols-2 gap-2.5 p-3 sm:gap-3 sm:p-4 lg:grid-cols-[2fr_1fr_auto]"><input className="field max-lg:col-span-2" name="q" defaultValue={s.q} placeholder="Bill number, name, phone or email" aria-label="Search bills" /><select className="field" name="status" defaultValue={s.status} aria-label="Status"><option value="">All bills</option><option value="issued">Issued</option><option value="unpaid">Not paid yet</option><option value="cancelled">Cancelled</option></select><button className="btn-main">Search</button></form>
      {rows.length ? <BulkDocs url="/admin/print/offline"><div className="panel overflow-x-auto"><table className="table-x"><thead><tr><th><span className="sr-only">Select</span></th><th>Bill</th><th>Customer</th><th>Payment</th><th className="num">GST</th><th className="num">Total</th><th /></tr></thead><tbody>{rows.map((b) => <tr key={b.id}><td><input type="checkbox" name="ids" value={b.id} aria-label={`Select ${b.number}`} className="size-4" /></td><td><Link className="link font-medium" href={`/admin/offline-bills/${b.id}`}>{b.number}</Link><span className="block text-muted">{date(b.issued_at)}</span>{b.status === "cancelled" && <Badge value="cancelled" />}</td><td>{b.customer_name}<span className="block text-muted">{b.customer_phone}</span></td><td>{b.status === "issued" && (b.payment_status === "paid" ? method(b.payment_method) : <Badge value="unpaid" />)}</td><td className="num">{b.tax_paise ? rupees(b.tax_paise) : ""}</td><td className="num">{rupees(b.total_paise)}</td><td><FileLink className="link" href={`/admin/print/offline?ids=${b.id}`}>PDF</FileLink></td></tr>)}</tbody></table></div></BulkDocs>
        : <div className="panel"><Empty>{term || s.status ? "No bills match." : <>No offline bills in this period. <Link className="link" href="/admin/offline-bills/new">Make one</Link></>}</Empty></div>}
      <div className="mt-4 flex items-center justify-between text-sm text-muted"><p>{count} {count === 1 ? "bill" : "bills"}{live.length > 0 && `, ${rupees(live.reduce((n, b) => n + b.total_paise, 0))} on this page`}</p><div className="flex gap-2">{page > 1 && <Link className="btn-plain" href={link(page - 1)}>Newer</Link>}{(count ?? 0) > page * size && <Link className="btn-plain" href={link(page + 1)}>Older</Link>}</div></div>
      <p className="mt-6 max-w-3xl text-sm text-muted">Offline bills have their own numbers and stay out of online orders, invoices and sales reports. They don&apos;t change stock: record what left the shelf in <Link href="/admin/inventory" className="link">Inventory</Link>.</p>
    </>
  );
}
