import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, rupees } from "@/lib/format";
import { must } from "@/lib/must";
import type { Address } from "@/lib/types";

export const metadata = { title: "Customer" };
export default async function Customer({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const email = (await searchParams).email?.toLowerCase();
  if (!email) notFound();
  const { supabase: db } = await requireAdmin();
  const [orders, { data: p }] = await Promise.all([db.from("orders").select("id, order_number, created_at, status, payment_status, total_paise, refunded_paise, phone, shipping_address").eq("email", email).eq("is_test", false).order("created_at", { ascending: false }).then(must), db.from("profiles").select("id, full_name, phone, created_at").eq("email", email).maybeSingle()]);
  if (!orders.length && !p) notFound();
  const saved = p ? must(await db.from("addresses").select("*").eq("user_id", p.id)) : [];
  const real = orders.filter((o) => !["expired", "pending_payment", "cancelled"].includes(o.status));
  const spent = real.reduce((n, o) => n + (o.payment_status === "unpaid" ? 0 : o.total_paise - o.refunded_paise), 0);
  const line = (a: Address) => [a.full_name, a.line1, a.line2, a.city, a.state, a.pincode, a.phone].filter(Boolean).join(", ");
  const addresses = [...new Set([...saved, ...orders.map((o) => o.shipping_address)].map((a) => line(a as Address)))];
  return (
    <><PageHead title={p?.full_name || orders[0]?.shipping_address.full_name || email} back={{ href: "/admin/customers", label: "Customers" }} />
      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Total spent", rupees(spent)], ["Orders", real.length], ["Average order", real.length ? rupees(Math.round(real.reduce((n, o) => n + o.total_paise, 0) / real.length)) : "None"], ["Customer since", date(orders.at(-1)?.created_at ?? p?.created_at)]].map(([k, v]) => <div key={k} className="panel p-4"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-xl font-semibold">{v}</dd></div>)}</dl>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]"><Panel title="Orders" flush>{orders.length ? <table className="table-x"><tbody>{orders.map((o) => <tr key={o.id}><td><Link className="link" href={`/admin/orders/${o.id}`}>{o.order_number}</Link></td><td>{date(o.created_at)}</td><td><Badge value={o.status} /></td><td className="num">{rupees(o.total_paise)}</td></tr>)}</tbody></table> : <Empty>No orders yet.</Empty>}</Panel>
        <Panel title="Contact"><p className="text-sm"><a className="link" href={`mailto:${email}`}>{email}</a><br />{p?.phone || orders[0]?.phone}<br />{p ? "Has an account" : "Orders as a guest"}</p><h3 className="mt-4 mb-1 text-sm font-medium">Addresses</h3><ul className="space-y-2 text-sm text-muted">{addresses.map((a) => <li key={a}>{a}</li>)}</ul></Panel></div></>
  );
}
