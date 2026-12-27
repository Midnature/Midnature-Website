import type { Metadata } from "next";
import { CircleCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { unlockBill } from "../../actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";
import { RememberOrder } from "@/components/last-order";
import Link from "@/components/link";
import { OrderSummary, Tracking, statusLabel } from "@/components/order-parts";
import { PayAgain } from "@/components/pay-again";
import { ReviewForms } from "@/components/review-form";
import { BillButtons } from "@/components/track-form";
import { SUPPORT_EMAIL, mailto } from "@/lib/contact";
import { date, method } from "@/lib/format";
import { canReview, mayOpenBill, passOpens, reviewedIn } from "@/lib/order-access";
import { serviceClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Shown straight after checkout, guests included. The long random id is what lets someone see it, so no address is shown.
    The bill has the address, so it needs proof of ownership too (lib/order-access.ts). */
export default async function OrderPlaced({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params, { k } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = serviceClient();
  await db.rpc("expire_unpaid_orders");
  const { data: o } = await db.from("orders").select("*, order_items(*), documents(kind, number, status)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const club = o.kind === "membership";
  const waiting = o.status === "pending_payment", placed = !waiting && o.status !== "expired";
  const invoice = o.documents.find((d: { kind: string }) => d.kind === "invoice");
  const mine = placed && (await mayOpenBill(o, k));
  const reviewed = canReview(o) && mine ? await reviewedIn(o.id) : [];
  const products = [...new Map(o.order_items.filter((i: { product_id: string | null; quantity: number; refunded_quantity: number }) => i.product_id && i.quantity > i.refunded_quantity).map((i: { product_id: string; product_name: string }) => [i.product_id, i.product_name])).entries()] as [string, string][];
  return (
    <AuthCard title={club && o.status === "delivered" ? "Your membership has started" : statusLabel(o.status)} wide>
      {placed && !club && <RememberOrder number={o.order_number} />}
      <div className="-mt-3 mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl bg-wash p-4">
        <div><p className="text-sm text-muted">Order number</p><p className="text-xl font-bold tracking-wide">{o.order_number}</p></div>
        <p className="text-sm text-muted">{date(o.created_at)}<br />{method(o.payment_method)}{invoice && <><br />Invoice {invoice.number}{invoice.status === "cancelled" && " (cancelled)"}</>}</p>
      </div>
      {waiting && o.razorpay_order_id && (
        <div className="my-6 rounded-md bg-warn-wash p-4"><p className="mb-3 text-sm">We haven&apos;t received your payment. {!club && "Your items are held for 30 minutes from when you ordered. "}If you&apos;ve just paid, refresh this page in a minute before paying again.</p>
          <PayAgain orderKey={process.env.RAZORPAY_KEY_ID ?? ""} razorpayOrder={o.razorpay_order_id} amount={o.total_paise} name={o.shipping_address.full_name} email={o.email} phone={o.phone} /></div>
      )}
      {o.status === "expired" && <p className="my-6">Nothing was charged{!club && ", and the items are back on sale"}. <Link href={club ? "/harvest-club/join" : "/shop"} className="link">Start again</Link></p>}
      {club && o.status === "delivered" && <p className="mb-6">Your card and everything that comes with it are in your account. <Link href="/account/club" className="pill-green mt-4">Open my card</Link></p>}
      {o.status === "confirmed" && <p className="mb-6 flex items-start gap-3"><CircleCheck aria-hidden className="mt-0.5 shrink-0 text-good" /><span>Thank you. Keep the order number: with it and your phone number you can <Link href="/track" className="link">track the order</Link> any time.</span></p>}
      <Tracking order={o} />
      <OrderSummary items={o.order_items} order={o} />
      {o.is_test && <p className="mt-4 rounded-lg bg-warn-wash p-3 text-sm">Test payment: no money was taken{!club && ", and nothing will be sent"}.</p>}
      <p className="mt-6 border-t border-line pt-4 text-sm text-muted">Something not right? <a className="link" href={mailto(SUPPORT_EMAIL, `Help with order ${o.order_number}`)}>Email {SUPPORT_EMAIL}</a></p>
      {invoice && (
        <section className="mt-6 border-t border-line pt-6"><h2 className="display mb-3 text-lg">Your bill</h2>
          {mine ? <BillButtons order={o.id} pass={passOpens(o.id, k) ? k : null} /> : (
            <ActionForm action={unlockBill} className="max-w-sm space-y-3"><input type="hidden" name="id" value={o.id} /><p className="text-sm text-muted">It shows your address, so confirm the phone number on this order first.</p><Field label="Phone number"><input className="field" name="phone" type="tel" inputMode="tel" required autoComplete="tel" /></Field><Submit>Show my bill</Submit></ActionForm>
          )}
        </section>
      )}
      {canReview(o) && reviewed && products.length > 0 && (
        <section id="review" className="mt-6 scroll-mt-32 border-t border-line pt-6"><h2 className="display text-lg">Leave a review</h2><p className="mt-1 mb-4 text-sm text-muted">Only if you&apos;d like to, now or later from this page.</p>
          {mine ? <ReviewForms order={o.id} products={products} done={reviewed} pass={passOpens(o.id, k) ? k : null} /> : <p className="text-sm text-muted">Confirm your phone number above first.</p>}
        </section>
      )}
    </AuthCard>
  );
}
