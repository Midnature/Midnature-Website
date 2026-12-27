import { Badge } from "@/components/ui";
import { date, dateTime, label, rupees } from "@/lib/format";

type Item = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_paise: number; refunded_quantity: number };
type Totals = { subtotal_paise: number; discount_paise: number; coupon_code: string | null; club_offer?: string | null; kind?: string; shipping_paise: number; tax_paise: number; gst_applied: boolean; prices_include_gst: boolean; total_paise: number; refunded_paise: number };

export function OrderSummary({ items, order: o }: { items: Item[]; order: Totals }) {
  const row = (k: string, v: string, b = false) => <div className={`flex justify-between py-1 ${b ? "border-t border-line pt-2 mt-1 font-semibold" : ""}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
  return (
    <>
      <ul className="divide-y divide-line text-sm">
        {items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-3"><span>{i.quantity} × {i.product_name}, {i.variant_label}{i.refunded_quantity > 0 && <span className="text-muted"> ({i.refunded_quantity} returned)</span>}</span><span className="tabular-nums">{rupees(i.unit_price_paise * i.quantity)}</span></li>)}
      </ul>
      <dl className="border-t border-line pt-3 text-sm">
        {row("Items", rupees(o.subtotal_paise))}
        {o.discount_paise > 0 && row(o.club_offer === "birthday" ? "Harvest Club birthday price" : o.club_offer ? "Harvest Club price" : `Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, "-" + rupees(o.discount_paise))}
        {o.kind !== "membership" && row("Delivery", o.shipping_paise ? rupees(o.shipping_paise) : "Free")}
        {o.gst_applied && row(o.prices_include_gst ? "GST included" : "GST", rupees(o.tax_paise))}
        {row("Total", rupees(o.total_paise), true)}
        {o.refunded_paise > 0 && row("Refunded or credited", "-" + rupees(o.refunded_paise))}
      </dl>
    </>
  );
}

export const Timeline = ({ events }: { events: { id: number; status: string; note: string | null; created_at: string }[] }) => (
  <ol className="space-y-3 text-sm">{events.map((e) => <li key={e.id} className="flex items-start gap-3"><Badge value={e.status} /><div><p className="text-muted">{dateTime(e.created_at)}</p>{e.note && <p>{e.note}</p>}</div></li>)}</ol>
);

export const Tracking = ({ order: o }: { order: { courier: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery_on?: string | null; status?: string } }) => (
  <div className="space-y-1 text-sm empty:hidden">
    {o.tracking_number && <p>{o.courier || "Courier"}: {o.tracking_url ? <a className="link" href={o.tracking_url} target="_blank" rel="noopener noreferrer">{o.tracking_number}</a> : o.tracking_number}</p>}
    {o.estimated_delivery_on && !["delivered", "returned", "cancelled"].includes(o.status ?? "") && <p>Expected by {date(o.estimated_delivery_on)}</p>}
  </div>
);

export const statusText: Record<string, string> = {
  pending_payment: "Waiting for payment", confirmed: "Order confirmed", processing: "Being prepared", packed: "Packed", shipped: "On its way", out_for_delivery: "Out for delivery", delivered: "Delivered", returned: "Returned",
  cancelled: "Cancelled", expired: "Payment wasn't completed", on_hold: "We're checking stock and will be in touch",
};
export const statusLabel = (s: string) => statusText[s] ?? label(s);
