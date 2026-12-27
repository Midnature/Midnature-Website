import { notFound } from "next/navigation";
import { z } from "zod";
import { cancelMembership } from "../../actions";
import { ActionForm, Field, Submit } from "@/components/form";
import Link from "@/components/link";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { MONTHS } from "@/lib/club-price";
import { date, dateTime, rupees } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Member" };
type Term = { id: string; kind: string; order_id: string | null; starts_on: string; ends_on: string; price_paise: number; is_test: boolean; reason: string | null; ended_at: string | null; ended_why: string | null; created_at: string; order: { order_number: string; payments: { reference: string | null }[] } | null };
const KIND: Record<string, string> = { joined: "Joined", renewal: "Renewed", complimentary: "Complimentary" };
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase: db } = await requireAdmin();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: m } = await db.from("memberships").select("*, terms:membership_terms(*, order:orders(order_number, payments(reference)))").eq("id", id).maybeSingle();
  if (!m) notFound();
  const [now, orders, box] = await Promise.all([
    db.rpc("admin_members", { p_search: m.member_no, p_status: "", p_limit: 1, p_offset: 0 }).then(must),
    m.user_id ? db.from("orders").select("id, order_number, created_at, status, total_paise, discount_paise, club_offer, honey_box, payment_method").eq("user_id", m.user_id).eq("kind", "goods").not("status", "in", "(expired,pending_payment)").order("created_at", { ascending: false }).limit(100).then(must) : [],
    m.user_id ? db.from("honey_boxes").select("items, every_months, status, next_on").eq("user_id", m.user_id).maybeSingle().then((r) => r.data) : null,
  ]);
  const status = (now as { status: string }[])[0]?.status ?? "expired", terms = (m.terms as Term[]).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const ids = ((box?.items ?? []) as { variant_id: string; quantity: number }[]), names = ids.length ? new Map((must(await db.from("product_variants").select("id, label, product:products(name)").in("id", ids.map((i) => i.variant_id))) as unknown as { id: string; label: string; product: { name: string } }[]).map((v) => [v.id, `${v.product.name}, ${v.label}`])) : new Map();
  return (
    <>
      <PageHead title={m.full_name} back={{ href: "/admin/club", label: "Harvest Club" }}><Badge value={status === "active" ? "active" : "cancelled"}>{status === "active" ? "Active" : status === "expired" ? "Expired" : "Cancelled"}</Badge></PageHead>
      {m.cancelled_at && <p className="mb-6 rounded-lg bg-bad-wash p-4 text-sm">Cancelled on {date(m.cancelled_at)}: {m.cancel_reason}</p>}
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Panel title="Membership history" flush><table className="table-x"><thead><tr><th>Year</th><th>How</th><th>Record</th><th className="num">Paid</th></tr></thead><tbody>{terms.map((t) => <tr key={t.id}><td>{date(t.starts_on)} to {date(t.ends_on)}{t.ended_at && <span className="block text-bad">Ended early on {date(t.ended_at)}. {t.ended_why}</span>}</td><td>{KIND[t.kind]}<span className="block text-muted">{dateTime(t.created_at)}</span>{t.is_test && <Badge value="pending">Test payment</Badge>}</td><td>{t.order_id ? <><Link className="link" href={`/admin/orders/${t.order_id}`}>{t.order?.order_number}</Link><span className="block text-muted">{t.order?.payments[0]?.reference}</span></> : t.reason}</td><td className="num">{rupees(t.price_paise)}</td></tr>)}</tbody></table></Panel>
          <Panel title="Orders" flush>{orders.length ? <table className="table-x"><thead><tr><th>Order</th><th>Status</th><th className="num">Member saving</th><th className="num">Total</th></tr></thead><tbody>{orders.map((o) => <tr key={o.id}><td><Link className="link" href={`/admin/orders/${o.id}`}>{o.order_number}</Link><span className="block text-muted">{date(o.created_at)}{o.honey_box && ", honey box"}{o.payment_method === "cod" && ", COD"}</span></td><td><Badge value={o.status} /></td><td className="num">{o.club_offer ? rupees(o.discount_paise) : ""}{o.club_offer === "birthday" && <span className="block text-muted">Birthday</span>}</td><td className="num">{rupees(o.total_paise)}</td></tr>)}</tbody></table> : <Empty>No orders yet.</Empty>}</Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Member"><dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm">{[["Member ID", m.member_no], ["Email", m.email], ["Phone", m.phone], ["Birthday month", m.birth_month ? MONTHS[m.birth_month - 1] : "Not given"], ["First joined", date(m.created_at)]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl></Panel>
          <Panel title="Monthly honey box">{box ? <div className="text-sm"><p className="mb-2"><Badge value={box.status} /></p><ul>{ids.map((i) => <li key={i.variant_id}>{i.quantity} × {names.get(i.variant_id) ?? "A jar no longer sold"}</li>)}</ul><p className="mt-2 text-muted">Every {box.every_months === 1 ? "month" : `${box.every_months} months`}{box.status === "active" && `, next due ${date(box.next_on)}`}</p></div> : <p className="text-sm text-muted">None planned.</p>}</Panel>
          {status !== "cancelled" && <Panel title="Cancel membership"><ActionForm action={cancelMembership} confirm="Cancel this membership? Its benefits stop at once."><input type="hidden" name="id" value={m.id} /><p className="text-sm text-muted">Benefits stop straight away. To give the money back, open the order in the history and refund it: a full refund also ends that year.</p><Field label="Reason"><input className="field" name="reason" required minLength={5} maxLength={300} /></Field><Submit className="btn-danger">Cancel membership</Submit></ActionForm></Panel>}
        </div>
      </div>
    </>
  );
}
