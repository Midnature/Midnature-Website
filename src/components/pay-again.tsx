"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pay } from "@/components/razorpay";

export function PayAgain(props: { orderKey: string; razorpayOrder: string; amount: number; name: string; email: string; phone: string }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <>
      <button className="pill-gold" disabled={state.busy} onClick={async () => {
        setState({ busy: true });
        try {
          await pay({ key: props.orderKey, order_id: props.razorpayOrder, amount: props.amount, name: props.name, email: props.email, phone: props.phone });
          setState({}); router.refresh();
        } catch (e) { setState({ error: (e as Error).message }); }
      }}>{state.busy ? "Working…" : "Complete payment"}</button>
      {state.error && <p role="alert" className="mt-2 text-sm text-bad">{state.error}</p>}
    </>
  );
}
