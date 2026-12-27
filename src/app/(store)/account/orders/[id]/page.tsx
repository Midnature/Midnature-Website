import { FileLink } from "@/components/file-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ReviewForms } from "@/components/review-form";
import { OrderSummary, Timeline, Tracking, statusLabel } from "@/components/order-parts";
import { Page } from "@/components/page";
import { PageHead, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { date, label, method } from "@/lib/format";
import { serviceClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Order", robots: { index: false } };
export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase: db } = await requireUser(`/account/orders/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: o } = await db.from("orders").select("*, order_items(*), order_events(*), documents(id, kind, number, status)").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!o) notFound();
  const a = o.shipping_address;
  const products = [...new Map(o.order_items.filter((i: { product_id: string }) => i.product_id).map((i: { product_id: string; product_name: string }) => [i.product_id, i.product_name])).entries()] as [string, string][];
  const { data: said } = o.status === "delivered" ? await serviceClient().from("reviews").select("product_id").or(`order_id.eq.${o.id},user_id.eq.${user.id}`) : { data: [] };
  const done = (said ?? []).map((r) => r.product_id as string);
  return (
    <Page>
      <PageHead title={o.kind === "membership" && o.status === "delivered" ? "Harvest Club membership" : statusLabel(o.status)} back={{ href: "/account", label: "Your account" }} />
      <p className="mb-6 text-muted">Order {o.order_number}, {date(o.created_at)}, {method(o.payment_method)}</p>
      <div className="grid gap-6 md:grid-cols-[1fr_20rem]">
        <div className="space-y-6"><Panel title="Items"><OrderSummary items={o.order_items} order={o} /></Panel>
          {o.status === "delivered" && products.length > 0 && <Panel title="Write a review"><ReviewForms order={o.id} products={products} done={done} /></Panel>}
        </div>
        <div className="space-y-6">
          <Panel title="Progress"><div className="space-y-3"><Tracking order={o} /><Timeline events={o.order_events.sort((x: { id: number }, y: { id: number }) => x.id - y.id)} /></div></Panel>
          {o.kind !== "membership" && <Panel title="Delivery address"><address className="text-sm not-italic">{a.full_name}<br />{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}<br />{a.phone}</address></Panel>}
          {o.documents.length > 0 && <Panel title="Documents"><ul className="space-y-2 text-sm">{o.documents.map((d: { id: string; kind: string; number: string; status: string }) => <li key={d.id}><FileLink className="link" href={`/account/documents/${d.id}`}>{label(d.kind)} {d.number}</FileLink>{d.status === "cancelled" && " (cancelled)"}</li>)}</ul></Panel>}
        </div>
      </div>
    </Page>
  );
}
