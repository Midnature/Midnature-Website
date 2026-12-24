"use client";
import { Download } from "lucide-react";
import { useActionState } from "react";
import { trackOrder } from "@/app/(store)/actions";
import { PrintButton } from "@/components/admin/print";
import { FileLink } from "@/components/file-link";
import { Field, Notice, Submit } from "@/components/form";
import Link from "@/components/link";
import { Timeline, Tracking, statusLabel } from "@/components/order-parts";

/** Print and download, for whoever the server gave a pass to. */
export const BillButtons = ({ order, pass }: { order: string; pass?: string | null }) => {
  const url = `/api/orders/${order}/bill${pass ? `?t=${encodeURIComponent(pass)}` : ""}`;
  return <div className="flex flex-wrap gap-2.5"><PrintButton url={url}>Print bill</PrintButton><FileLink href={url}><Download aria-hidden size={16} />Download bill</FileLink></div>;
};

export function TrackForm({ number = "" }: { number?: string }) {
  const [state, run] = useActionState(trackOrder, null);
  const o = state?.order;
  return (
    <>
      <form action={run} className="space-y-4">
        <Field label="Order or invoice number"><input className="field uppercase" name="number" required maxLength={24} defaultValue={number} key={number} placeholder="MN261224-ABC234" autoComplete="off" /></Field>
        <Field label="Phone number used for the order"><input className="field" name="phone" type="tel" inputMode="tel" required maxLength={16} autoComplete="tel" /></Field>
        <Submit className="pill-green w-full sm:w-auto">Track order</Submit><Notice state={state} />
      </form>
      {o && (
        <section aria-live="polite" className="mt-7 space-y-4 border-t border-line pt-6">
          <div><h2 className="display text-xl">{statusLabel(o.status)}</h2><p className="text-sm text-muted">Order {o.order_number}</p></div>
          <ul className="text-sm">{o.items.map((i) => <li key={i}>{i}</li>)}</ul>
          <Tracking order={o} /><Timeline events={o.events} />
          {o.bill && <BillButtons order={o.id} pass={o.bill} />}
          {o.bill && o.status === "delivered" && <Link href={`/order/${o.id}?k=${encodeURIComponent(o.bill)}`} className="pill-gold">Write a review</Link>}
        </section>
      )}
    </>
  );
}
