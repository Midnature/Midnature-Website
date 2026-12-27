import { Suspense } from "react";
import { BackupAlert } from "@/components/admin/backup-alert";
import Link from "@/components/link";
import { MonthsChart } from "@/components/admin/months-chart";
import { Period } from "@/components/admin/period";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, dateTime, method, rupees } from "@/lib/format";
import { must } from "@/lib/must";
import type { ReportData } from "@/lib/reports/tables";
import type { Summary } from "@/lib/types";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const r = range(await searchParams);
  const { supabase: db } = await requireAdmin();
  const [rep, months, todo, orders, payments, refunds] = await Promise.all([
    db.rpc("admin_report", { p_from: r.from, p_to: r.to, p_sections: ["summary", "products", "inventory"] }).then(must), db.rpc("admin_months", { p_count: 12 }).then(must), db.rpc("admin_attention").then(must),
    db.from("orders").select("id, order_number, created_at, status, total_paise, shipping_address").eq("is_test", false).not("status", "in", "(expired,pending_payment)").order("created_at", { ascending: false }).limit(6).then(must),
    db.from("payments").select("id, amount_paise, method, received_at, order:orders!inner(id, order_number)").eq("order.is_test", false).order("received_at", { ascending: false }).limit(8).then(must),
    db.from("refunds").select("id, amount_paise, method, completed_at, order:orders!inner(id, order_number)").eq("order.is_test", false).eq("status", "completed").order("completed_at", { ascending: false }).limit(8).then(must),
  ]);
  const { summary: s, products, inventory } = rep as Required<ReportData>;
  const low = inventory.filter((i) => i.low);
  type Tx = { id: string; amount_paise: number; method: string; at: string; order: { id: string; order_number: string } | null };
  const tx: Tx[] = [...(payments as unknown as (Tx & { received_at: string })[]).map((p) => ({ ...p, at: p.received_at })), ...(refunds as unknown as (Tx & { completed_at: string })[]).map((p) => ({ ...p, at: p.completed_at, amount_paise: -p.amount_paise }))].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);
  const cards: [string, string, string?][] = [
    ["Total revenue", rupees(s.net_sales), "After discounts and refunds, before GST"], ["Gross profit", rupees(s.gross_profit), `Product cost ${rupees(s.cogs)}`], ["Net profit", rupees(s.net_profit), "After expenses, fees and losses"], ["Total expenses", rupees(s.expenses)],
    ["Orders", String(s.orders)], ["Pending orders", String(s.orders_pending), "Not shipped yet"], ["Completed orders", String(s.orders_completed), "Delivered"], ["All customers", String(todo.customers), "Accounts and guests, all time"],
  ];
  const tasks = ([[todo.on_hold, "paid but waiting for stock", "/admin/orders?status=on_hold"], [todo.refund_due, "cancelled and owed a refund", "/admin/orders?view=refund_due"], [todo.refunds_pending, "refunds still processing", "/admin/orders?view=refund_pending"], [todo.to_ship, "ready to pack", "/admin/orders?view=to_ship"], [todo.cod_due, "delivered, cash not recorded", "/admin/orders?view=cod_due"], [todo.low_stock, "sizes low on stock", "/admin/inventory?low=1"], [todo.support, "people waiting in chat", "/admin/support"], [todo.enquiries, "new enquiries", "/admin/enquiries"], [todo.reviews, "reviews to check", "/admin/reviews"]] as [number, string, string][]).filter(([n]) => n > 0);
  return (
    <>
      <PageHead title="Dashboard"><Period {...r} /></PageHead>
      <Suspense><BackupAlert /></Suspense>
      {s.units_without_cost > 0 && <p role="alert" className="mb-6 rounded-lg bg-warn-wash p-4 text-sm text-warn">{s.units_without_cost} units sold in this period have no purchase cost, so profit looks higher than it is. <Link className="link" href="/admin/inventory">Add costs when you receive stock</Link>.</p>}
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">{cards.map(([k, v, h], i) => <div key={k} className={`rounded-lg border p-4 ${i === 0 ? "forest border-gold text-white" : "border-line bg-white"}`}><dt className={`text-sm ${i === 0 ? "text-gold-light" : "text-muted"}`}>{k}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{v}</dd>{h && <dd className={`mt-1 text-xs ${i === 0 ? "text-white/80" : "text-muted"}`}>{h}</dd>}</div>)}</dl>
      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel title="Last 12 months"><MonthsChart months={months as Summary[]} /></Panel>
        <Panel title="To do" flush>{tasks.length ? <ul className="divide-y divide-line text-sm">{tasks.map(([n, t, href]) => <li key={t}><Link href={href} className="flex gap-3 px-4 py-3 hover:bg-gold-wash"><strong className="w-8 text-right tabular-nums">{n}</strong>{t}</Link></li>)}</ul> : <Empty>Nothing waiting on you.</Empty>}</Panel>
        <Panel title="Recent orders" flush action={<Link href="/admin/orders" className="link text-sm">All orders</Link>}>{orders.length ? <table className="table-x"><tbody>{orders.map((o) => <tr key={o.id}><td><Link className="link" href={`/admin/orders/${o.id}`}>{o.order_number}</Link><span className="block text-muted">{o.shipping_address.full_name}</span></td><td>{date(o.created_at)}</td><td><Badge value={o.status} /></td><td className="num">{rupees(o.total_paise)}</td></tr>)}</tbody></table> : <Empty>No orders yet.</Empty>}</Panel>
        <Panel title="Recent transactions" flush>{tx.length ? <table className="table-x"><tbody>{tx.map((t) => <tr key={t.id}><td>{t.order && <Link className="link" href={`/admin/orders/${t.order.id}`}>{t.order.order_number}</Link>}<span className="block text-muted">{method(t.method)}, {dateTime(t.at)}</span></td><td className={`num font-medium ${t.amount_paise < 0 ? "text-bad" : "text-good"}`}>{rupees(t.amount_paise)}</td></tr>)}</tbody></table> : <Empty>No payments yet.</Empty>}</Panel>
        <Panel title="Best sellers in this period" flush>{products.length ? <table className="table-x"><thead><tr><th>Product</th><th className="num">Units</th><th className="num">Sales before GST</th></tr></thead><tbody>{products.slice(0, 6).map((p) => <tr key={`${p.name}${p.label}`}><td>{p.name}, {p.label}</td><td className="num">{p.units}</td><td className="num">{rupees(Number(p.sales))}</td></tr>)}</tbody></table> : <Empty>No sales in this period.</Empty>}</Panel>
        <Panel title="Low stock" flush>{low.length ? <table className="table-x"><tbody>{low.slice(0, 8).map((i) => <tr key={String(i.variant_id)}><td>{i.product}, {i.size}</td><td className="num"><Badge value={Number(i.available) <= 0 ? "out_of_stock" : "low"}>{i.available} left</Badge></td></tr>)}</tbody></table> : <Empty>Everything is above its alert level.</Empty>}</Panel>
      </div>
    </>
  );
}
