import { FileLink } from "@/components/file-link";
import Link from "@/components/link";
import { OrderTabs } from "@/components/admin/order-tabs";
import { BulkBar } from "@/components/admin/bulk";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, method, rupees } from "@/lib/format";
import { must } from "@/lib/must";

const STATUSES = [["", "All statuses"], ["confirmed", "Confirmed"], ["processing", "Processing"], ["packed", "Packed"], ["shipped", "Shipped"], ["out_for_delivery", "Out for delivery"], ["delivered", "Delivered"], ["returned", "Returned"], ["on_hold", "On hold"], ["cancelled", "Cancelled"], ["pending_payment", "Waiting for payment"], ["expired", "Payment not completed"]];
const VIEWS: Record<string, string> = { to_ship: "Ready to pack", refund_due: "Cancelled and owed a refund", refund_pending: "Refunds still processing", cod_due: "Delivered, cash not recorded", tests: "Test orders" };
type Q = { q?: string; status?: string; payment?: string; from?: string; to?: string; page?: string; view?: string };

export default async function Orders({ searchParams }: { searchParams: Promise<Q> }) {
  const s = await searchParams;
  const { supabase: db } = await requireAdmin();
  const page = Math.max(1, Number(s.page) || 1), size = 50;
  let q = db.from("orders").select("id, order_number, created_at, status, payment_method, payment_status, is_test, kind, total_paise, refunded_paise, email, phone, shipping_address", { count: "exact" }).eq("is_test", s.view === "tests");
  if (s.status) q = q.eq("status", s.status); else if (!s.view && !s.q) q = q.not("status", "in", "(expired,pending_payment)");
  if (s.payment) q = q.eq("payment_status", s.payment);
  if (s.from) q = q.gte("created_at", `${s.from}T00:00:00+05:30`);
  if (s.to) q = q.lte("created_at", `${s.to}T23:59:59.999+05:30`);
  if (s.view === "to_ship") q = q.in("status", ["confirmed", "processing", "packed"]);
  if (s.view === "refund_due") q = q.eq("status", "cancelled").in("payment_status", ["paid", "partially_refunded"]);
  if (s.view === "cod_due") q = q.eq("status", "delivered").eq("payment_status", "unpaid");
  if (s.view === "refund_pending") q = q.in("id", must(await db.from("refunds").select("order_id").eq("status", "pending")).map((r) => r.order_id));
  const term = s.q?.replace(/[^\p{L}\p{N}@.+\- ]/gu, "").trim();
  if (term) q = q.or(["order_number", "email", "phone", "shipping_address->>full_name", "tracking_number"].map((c) => `${c}.ilike."%${term}%"`).join(","));
  const { data, count, error } = await q.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  if (error) throw new Error(error.message);
  const link = (p: number) => "?" + new URLSearchParams(Object.entries({ ...s, page: String(p) }).filter(([, v]) => v) as [string, string][]);
  const span = s.from || s.to ? `&from=${s.from || "2024-01-01"}&to=${s.to || ""}&period=custom` : "&period=year";
  return (
    <>
      <PageHead title={s.view ? VIEWS[s.view] ?? "Orders" : "Orders"}>{(["xlsx", "csv", "pdf"] as const).map((x) => <FileLink key={x} className="btn-plain" href={`/admin/reports/download?report=orders&format=${x}${span}`}>{x.toUpperCase()}</FileLink>)}</PageHead>
      {(!s.view || s.view === "tests") && <OrderTabs on={s.view ? "tests" : "online"} />}
      {s.view === "tests" && <p className="mb-4 max-w-3xl text-sm text-muted">Paid with Razorpay&apos;s test keys, so no money moved. They are kept as a record and left out of sales, orders, customers, invoices and stock figures.</p>}
      <form className="panel mb-4 grid grid-cols-2 gap-2.5 p-3 sm:gap-3 sm:p-4 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
        <input className="field max-lg:col-span-2" name="q" defaultValue={s.q} placeholder="Order, name, email or phone" aria-label="Search orders" />
        <select className="field" name="status" defaultValue={s.status} aria-label="Status">{STATUSES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
        <select className="field" name="payment" defaultValue={s.payment} aria-label="Payment"><option value="">Any payment</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="partially_refunded">Partly refunded</option><option value="refunded">Refunded</option></select>
        <input className="field" type="date" name="from" defaultValue={s.from} aria-label="From date" /><input className="field" type="date" name="to" defaultValue={s.to} aria-label="To date" /><button className="btn-main max-lg:col-span-2">Search</button>
      </form>
      {data.length ? (
        <BulkBar>
          <div className="panel overflow-x-auto"><table className="table-x"><thead><tr><th><span className="sr-only">Select</span></th><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th className="num">Total</th></tr></thead>
            <tbody>{data.map((o) => <tr key={o.id} className="hover:bg-gold-wash/40"><td><input type="checkbox" name="ids" value={o.id} aria-label={`Select ${o.order_number}`} className="size-4" /></td><td><Link className="link font-medium" href={`/admin/orders/${o.id}`}>{o.order_number}</Link><span className="block text-muted">{date(o.created_at)}</span>{o.kind === "membership" && <Badge value="closed">Harvest Club</Badge>}{o.is_test && <Badge value="pending">Test payment</Badge>}{["confirmed", "processing", "packed"].includes(o.status) && !o.is_test && (o.payment_method === "cod" || o.payment_status === "paid") && <Link className="btn-main mt-1.5" href={`/admin/orders/${o.id}`}>Ship</Link>}</td><td>{o.shipping_address.full_name}<span className="block text-muted">{o.phone}</span></td><td><Badge value={o.status} /></td><td>{method(o.payment_method)}<span className="block"><Badge value={o.payment_status} /></span></td><td className="num">{rupees(o.total_paise)}{o.refunded_paise > 0 && <span className="block text-muted">-{rupees(o.refunded_paise)}</span>}</td></tr>)}</tbody></table></div>
        </BulkBar>
      ) : <div className="panel"><Empty>No orders match.</Empty></div>}
      <div className="mt-4 flex items-center justify-between text-sm text-muted"><p>{count} {count === 1 ? "order" : "orders"}</p><div className="flex gap-2">{page > 1 && <Link className="btn-plain" href={link(page - 1)}>Newer</Link>}{(count ?? 0) > page * size && <Link className="btn-plain" href={link(page + 1)}>Older</Link>}</div></div>
    </>
  );
}
