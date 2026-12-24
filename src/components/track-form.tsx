"use client";
import { useActionState } from "react";
import { trackOrder } from "@/app/(store)/actions";
import { Field, Notice, Submit } from "@/components/form";
import { Timeline, Tracking, statusLabel } from "@/components/order-parts";

export function TrackForm() {
  const [state, run] = useActionState(trackOrder, null);
  return (
    <>
      <form action={run} className="space-y-4">
        <Field label="Order number"><input className="field uppercase" name="number" required placeholder="MN261224-ABC234" autoComplete="off" /></Field>
        <Field label="Email used for the order"><input className="field" name="email" type="email" required autoComplete="email" /></Field>
        <Submit className="pill-green">Track order</Submit><Notice state={state} />
      </form>
      {state?.order && <section aria-live="polite" className="mt-10 space-y-4 border-t border-line pt-6"><h2 className="text-xl font-semibold">{statusLabel(state.order.status)}</h2><p className="text-sm text-muted">Order {state.order.order_number}</p><Tracking order={state.order} /><Timeline events={state.order.events} /></section>}
    </>
  );
}
