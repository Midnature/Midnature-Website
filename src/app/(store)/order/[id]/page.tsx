import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OrderSummary, statusLabel } from "@/components/order-parts";
import { PayAgain } from "@/components/pay-again";
import { AuthCard } from "@/components/auth-card";
import { serviceClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Shown straight after checkout, guests included. The long random id is what lets someone see it, so no address is shown. */
export default async function OrderPlaced({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = serviceClient();
  await db.rpc("expire_unpaid_orders");
  const { data: o } = await db.from("orders").select("*, order_items(*)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const waiting = o.status === "pending_payment";
  return (
    <AuthCard title={statusLabel(o.status)} wide>
      <p className="-mt-3 text-muted">Order {o.order_number}</p>
      {waiting && o.razorpay_order_id && (
        <div className="my-6 rounded-md bg-warn-wash p-4"><p className="mb-3 text-sm">We haven&apos;t received your payment. Your items are held for 30 minutes from when you ordered. If you&apos;ve just paid, refresh this page in a minute before paying again.</p>
          <PayAgain orderKey={process.env.RAZORPAY_KEY_ID ?? ""} razorpayOrder={o.razorpay_order_id} amount={o.total_paise} name={o.shipping_address.full_name} email={o.email} phone={o.phone} /></div>
      )}
      {o.status === "expired" && <p className="my-6">Nothing was charged, and the items are back on sale. <Link href="/shop" className="link">Start again</Link></p>}
      {o.status === "confirmed" && <p className="my-6">Thank you. Keep the order number: you can <Link href="/track" className="link">track the order</Link> with it and your email.</p>}
      <OrderSummary items={o.order_items} order={o} />
    </AuthCard>
  );
}
