import { FileLink } from "@/components/file-link";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { cancelOrder, checkRefund, recordPayment, refundOrder, setOrderStatus } from "../../actions";
import { PrintButton } from "@/components/admin/print";
import { ActionForm, Field, Submit } from "@/components/form";
import { OrderSummary, Timeline, Tracking } from "@/components/order-parts";
import { Badge, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime, fromPaise, label, method, rupees } from "@/lib/format";
import type { Doc } from "@/lib/types";

type Item = { id: string; product_name: string; variant_label: string; quantity: number; refunded_quantity: number; total_paise: number; unit_price_paise: number };
type Refund = { id: string; amount_paise: number; method: string; status: string; reason: string; reference: string | null; failure: string | null; created_at: string };

export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase: db } = await requireAdmin();
  const { data: o } = await db.from("orders").select("*, order_items(*), order_events(*), payments(*), refunds(*), documents(id, kind, number, status, issued_at, total_paise)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const items: Item[] = o.order_items, refunds: Refund[] = o.refunds, docs: Doc[] = o.documents.sort((a: Doc, b: Doc) => (a.issued_at < b.issued_at ? -1 : 1));
  const a = o.shipping_address, left = o.total_paise - o.refunded_paise;
  const active = ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "on_hold"].includes(o.status);
  const refundable = ["paid", "partially_refunded"].includes(o.payment_status) && left > 0;
  const returns = ["shipped", "out_for_delivery", "delivered", "returned"].includes(o.status);
  const next = ({ confirmed: ["processing", "packed", "shipped"], processing: ["packed", "shipped"], packed: ["shipped"], shipped: ["out_for_delivery", "delivered"], out_for_delivery: ["delivered"], delivered: ["returned"], on_hold: ["confirmed"] } as Record<string, string[]>)[o.status] ?? [];
  const words: Record<string, string> = { processing: "Start preparing", packed: "Mark as packed", out_for_delivery: "Out for delivery", returned: "Mark as returned", shipped: "Mark as shipped", delivered: "Mark as delivered", confirmed: "Stock is ready, confirm" };
  const print = `/admin/print/orders?ids=${o.id}&type=`;
  return (
    <>
      <PageHead title={o.order_number} back={{ href: "/admin/orders", label: "Orders" }}><Badge value={o.status} /><Badge value={o.payment_status} /></PageHead>
      {o.status === "cancelled" && refundable && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">This order is cancelled but {rupees(left)} hasn&apos;t been refunded yet.</p>}
      {o.status === "on_hold" && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">The payment arrived after the stock was released, and there wasn&apos;t enough left. Add stock and confirm it, or cancel and refund.</p>}
      <div className="mb-6 flex flex-wrap gap-2">{!["pending_payment", "expired"].includes(o.status) && <>{docs.some((d) => d.kind === "invoice") && <><PrintButton url={print + "invoice"}>Print bill</PrintButton><FileLink href={print + "invoice"}>Download bill</FileLink><PrintButton url={print + "invoice&size=thermal"}>Print 80 mm bill</PrintButton></>}<PrintButton url={print + "packing"}>Packing slip</PrintButton><PrintButton url={print + "label"}>Shipping label</PrintButton></>}</div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Panel title="Items"><OrderSummary items={items} order={o} /></Panel>
          {next.length > 0 && <Panel title="Next step"><ActionForm action={setOrderStatus}><input type="hidden" name="id" value={o.id} />
            {next.includes("shipped") && <div className="grid gap-4 sm:grid-cols-2"><Field label="Courier"><input className="field" name="courier" defaultValue={o.courier ?? ""} /></Field><Field label="Tracking number"><input className="field" name="tracking" defaultValue={o.tracking_number ?? ""} /></Field><Field label="Expected delivery (optional)"><input className="field" name="estimated" type="date" defaultValue={o.estimated_delivery_on ?? ""} /></Field><Field label="Tracking link (optional)"><input className="field" name="tracking_url" type="url" defaultValue={o.tracking_url ?? ""} /></Field></div>}
            <Field label="Note for the customer (optional)"><input className="field" name="note" maxLength={300} /></Field><div className="flex flex-wrap gap-2">{next.map((s, i) => <Submit key={s} name="status" value={s} className={s === "returned" || i !== next.length - 1 ? "btn-plain" : "btn-main"}>{words[s]}</Submit>)}</div></ActionForm></Panel>}
          {o.payment_method === "cod" && o.payment_status === "unpaid" && ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"].includes(o.status) && <Panel title={`Record ${rupees(o.total_paise)} received`}><ActionForm action={recordPayment}><input type="hidden" name="id" value={o.id} /><div className="grid gap-4 sm:grid-cols-2"><Field label="Received as"><select className="field" name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></Field><Field label="Reference (optional)"><input className="field" name="reference" /></Field></div><Submit>Record payment</Submit></ActionForm></Panel>}
          {refundable && (
            <Panel title="Refund"><p className="mb-4 text-sm text-muted">{rupees(left)} can still be refunded. A credit note is issued automatically.{o.payment_method === "razorpay" && " Choosing Razorpay sends real money back to the customer."}</p>
              <ActionForm action={refundOrder} confirm="Refund this order? This can't be undone."><input type="hidden" name="id" value={o.id} />
                {returns && <fieldset className="space-y-3"><legend className="mb-2 text-sm font-medium"><label className="flex items-center gap-2"><input type="radio" name="mode" value="items" defaultChecked />Returned items</label></legend>
                  {items.filter((i) => i.quantity > i.refunded_quantity).map((i) => <div key={i.id} className="grid items-center gap-2 text-sm sm:grid-cols-[1fr_6rem_14rem]"><span>{i.product_name}, {i.variant_label}</span><input className="field" type="number" name={`qty:${i.id}`} min={0} max={i.quantity - i.refunded_quantity} defaultValue={0} aria-label={`How many ${i.product_name} to refund`} /><select className="field" name={`cond:${i.id}`} aria-label={`What happens to returned ${i.product_name}`}><option value="restock">Put back in stock</option><option value="damaged">Came back damaged</option><option value="none">Not coming back</option></select></div>)}
                  {o.shipping_total_paise > o.shipping_refunded_paise && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="delivery" />Also refund delivery, {rupees(o.shipping_total_paise - o.shipping_refunded_paise)}</label>}</fieldset>}
                <div><label className="mb-2 flex items-center gap-2 text-sm font-medium"><input type="radio" name="mode" value="amount" defaultChecked={!returns} />An amount</label><input className="field max-w-48" name="amount" inputMode="decimal" defaultValue={returns ? "" : fromPaise(left)} aria-label="Amount to refund" /></div>
                <div className="grid gap-4 sm:grid-cols-2"><Field label="Pay back by"><select className="field" name="method" defaultValue={o.payment_method === "razorpay" ? "razorpay" : "upi"}>{o.payment_method === "razorpay" && <option value="razorpay">Razorpay (sends it now)</option>}<option value="upi">UPI, already sent</option><option value="bank_transfer">Bank transfer, already sent</option><option value="cash">Cash, already given</option></select></Field><Field label="Reference (if sent by hand)"><input className="field" name="reference" /></Field></div>
                <Field label="Reason"><input className="field" name="reason" required maxLength={300} /></Field><Submit className="btn-danger">Refund</Submit></ActionForm></Panel>
          )}
          {(active || o.status === "pending_payment") && <Panel title="Cancel order"><ActionForm action={cancelOrder} confirm="Cancel this order? This can't be undone."><input type="hidden" name="id" value={o.id} /><div className="grid gap-4 sm:grid-cols-2"><Field label="Reason"><input className="field" name="reason" required maxLength={300} /></Field>{["confirmed", "processing", "packed", "shipped", "out_for_delivery"].includes(o.status) && <Field label="The items"><select className="field" name="stock"><option value="restock">Go back in stock</option><option value="damaged">Are damaged</option></select></Field>}</div><Submit className="btn-danger">Cancel order</Submit></ActionForm></Panel>}
        </div>
        <div className="space-y-6">
          <Panel title="Customer"><address className="text-sm leading-relaxed not-italic"><strong>{a.full_name}</strong><br />{o.customer_business && <>{o.customer_business}<br /></>}{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}<br /><a className="link" href={`tel:${o.phone}`}>{o.phone}</a><br /><Link className="link" href={`/admin/customers/view?email=${encodeURIComponent(o.email)}`}>{o.email}</Link>{a.instructions && <><br />Delivery note: {a.instructions}</>}{o.customer_gstin && <><br />GSTIN {o.customer_gstin}</>}</address></Panel>
          <Panel title="Documents">{docs.length ? <ul className="space-y-3 text-sm">{docs.map((d) => <li key={d.id}><p className="font-medium">{label(d.kind)} {d.number}{d.status === "cancelled" && <span className="text-bad"> (cancelled)</span>}</p><p className="text-muted">{dateTime(d.issued_at)}, {rupees(d.total_paise)}</p><p className="mt-1 flex gap-4"><FileLink className="link" href={`/admin/print/documents?ids=${d.id}&download=1`}>Download PDF</FileLink><FileLink className="link" href={`/admin/print/documents?ids=${d.id}&size=thermal`}>80 mm</FileLink></p></li>)}</ul> : <p className="text-sm text-muted">The invoice is made when the order is confirmed.</p>}</Panel>
          <Panel title="Payments and refunds"><ul className="space-y-3 text-sm">
            {o.payments.map((p: { id: string; amount_paise: number; method: string; reference: string | null; received_at: string; fee_paise: number }) => <li key={p.id}><p className="font-medium text-good">{rupees(p.amount_paise)} received</p><p className="text-muted">{method(p.method)}{p.reference && `, ${p.reference}`}, {dateTime(p.received_at)}{p.fee_paise > 0 && `, fee ${rupees(p.fee_paise)}`}</p></li>)}
            {refunds.map((r) => <li key={r.id}><p className="font-medium text-bad">{rupees(r.amount_paise)} refund <Badge value={r.status} /></p><p className="text-muted">{method(r.method)}{r.reference && `, ${r.reference}`}, {r.reason}{r.failure && `. ${r.failure}`}</p>{r.status === "pending" && r.method === "razorpay" && <ActionForm action={checkRefund} className="mt-2 space-y-2"><input type="hidden" name="id" value={r.id} /><Submit className="btn-plain">Check with Razorpay</Submit></ActionForm>}</li>)}
            {!o.payments.length && !refunds.length && <li className="text-muted">Nothing received yet. {method(o.payment_method)}.</li>}</ul></Panel>
          <Panel title="History"><div className="space-y-4"><Tracking order={o} /><Timeline events={o.order_events.sort((x: { id: number }, y: { id: number }) => x.id - y.id)} /></div></Panel>
        </div>
      </div>
    </>
  );
}
