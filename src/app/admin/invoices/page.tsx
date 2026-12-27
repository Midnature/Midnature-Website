import { FileLink } from "@/components/file-link";
import Link from "@/components/link";
import { BulkDocs } from "@/components/admin/bulk-docs";
import { Period } from "@/components/admin/period";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, label, rupees } from "@/lib/format";

export const metadata = { title: "Invoices" };
type Row = { id: string; kind: string; number: string; status: string; issued_at: string; tax_paise: number; total_paise: number; gst_applied: boolean; order: { id: string; order_number: string; shipping_address: { full_name: string } } };
export default async function Invoices({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; kind?: string }> }) {
  const s = await searchParams, r = range(s);
  const { supabase: db } = await requireAdmin();
  let q = db.from("documents").select("id, kind, number, status, issued_at, tax_paise, total_paise, gst_applied, order:orders!inner(id, order_number, shipping_address)").eq("order.is_test", false).gte("issued_at", `${r.from}T00:00:00+05:30`).lte("issued_at", `${r.to}T23:59:59.999+05:30`);
  if (s.kind) q = q.eq("kind", s.kind);
  const { data, error } = await q.order("issued_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  return (
    <>
      <PageHead title="Invoices, credit notes and receipts"><Period {...r} /></PageHead>
      <nav aria-label="Type" className="mb-4 flex flex-wrap gap-2 text-sm">{[["", "All"], ["invoice", "Invoices"], ["credit_note", "Credit notes"], ["receipt", "Receipts"]].map(([k, n]) => <Link key={k} aria-current={(s.kind ?? "") === k ? "page" : undefined} className="rounded-full border border-line bg-white px-4 py-1.5 aria-[current]:border-brand aria-[current]:bg-brand aria-[current]:text-white" href={`?${new URLSearchParams({ ...r, kind: k })}`}>{n}</Link>)}</nav>
      <p className="mb-4 max-w-3xl text-sm text-muted">Numbers are given in order and never reused. An issued invoice can&apos;t be edited: cancelling an unpaid order cancels its invoice in the same month, and anything later or already paid gets a credit note.</p>
      {rows.length ? <BulkDocs><div className="panel overflow-x-auto"><table className="table-x"><thead><tr><th><span className="sr-only">Select</span></th><th>Number</th><th>Date</th><th>Customer</th><th>Order</th><th className="num">GST</th><th className="num">Total</th><th /></tr></thead><tbody>{rows.map((d) => <tr key={d.id}><td><input type="checkbox" name="ids" value={d.id} aria-label={`Select ${d.number}`} className="size-4" /></td><td><span className="font-medium">{d.number}</span><span className="block text-muted">{label(d.kind)}</span>{d.status === "cancelled" && <Badge value="cancelled" />}</td><td>{date(d.issued_at)}</td><td>{d.order.shipping_address.full_name}</td><td><Link className="link" href={`/admin/orders/${d.order.id}`}>{d.order.order_number}</Link></td><td className="num">{d.gst_applied && d.kind !== "receipt" ? rupees(d.tax_paise) : ""}</td><td className="num">{rupees(d.total_paise)}</td><td><FileLink className="link" href={`/admin/print/documents?ids=${d.id}&download=1`}>PDF</FileLink></td></tr>)}</tbody></table></div></BulkDocs> : <div className="panel"><Empty>Nothing issued in this period. Invoices are made automatically when an order is confirmed.</Empty></div>}
    </>
  );
}
