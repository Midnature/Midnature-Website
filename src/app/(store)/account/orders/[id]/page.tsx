import { FileLink } from "@/components/file-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { sendReview } from "../../../actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { OrderSummary, Timeline, Tracking, statusLabel } from "@/components/order-parts";
import { Page } from "@/components/page";
import { PageHead, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { date, label, method } from "@/lib/format";

export const metadata: Metadata = { title: "Order", robots: { index: false } };
export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase: db } = await requireUser(`/account/orders/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: o } = await db.from("orders").select("*, order_items(*), order_events(*), documents(id, kind, number, status)").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!o) notFound();
  const a = o.shipping_address;
  const products = [...new Map(o.order_items.filter((i: { product_id: string }) => i.product_id).map((i: { product_id: string; product_name: string }) => [i.product_id, i.product_name])).entries()] as [string, string][];
  return (
    <Page>
      <PageHead title={statusLabel(o.status)} back={{ href: "/account", label: "Your account" }} />
      <p className="mb-6 text-muted">Order {o.order_number}, {date(o.created_at)}, {method(o.payment_method)}</p>
      <div className="grid gap-6 md:grid-cols-[1fr_20rem]">
        <div className="space-y-6"><Panel title="Items"><OrderSummary items={o.order_items} order={o} /></Panel>
          {o.status === "delivered" && products.map(([pid, name]) => <Panel key={pid} title={`Review ${name}`}><ActionForm action={sendReview} resetOnOk><input type="hidden" name="product_id" value={pid} /><div className="grid grid-cols-2 gap-4"><Field label="Rating"><select className="field" name="rating" required defaultValue=""><option value="">Choose</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}</select></Field><Field label="Name to show"><input className="field" name="display_name" required maxLength={60} /></Field></div><Field label="Your review"><textarea className="field" name="body" rows={3} required minLength={10} maxLength={1500} /></Field><Submit>Send review</Submit></ActionForm></Panel>)}
        </div>
        <div className="space-y-6">
          <Panel title="Progress"><div className="space-y-3"><Tracking order={o} /><Timeline events={o.order_events.sort((x: { id: number }, y: { id: number }) => x.id - y.id)} /></div></Panel>
          <Panel title="Delivery address"><address className="text-sm not-italic">{a.full_name}<br />{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}<br />{a.phone}</address></Panel>
          {o.documents.length > 0 && <Panel title="Documents"><ul className="space-y-2 text-sm">{o.documents.map((d: { id: string; kind: string; number: string; status: string }) => <li key={d.id}><FileLink className="link" href={`/account/documents/${d.id}`}>{label(d.kind)} {d.number}</FileLink>{d.status === "cancelled" && " (cancelled)"}</li>)}</ul></Panel>}
        </div>
      </div>
    </Page>
  );
}
