"use client";
import Image from "next/image";
import Link from "@/components/link";
import { useState } from "react";
import { CartSuggestions } from "@/components/cart-suggestions";
import { Quantity } from "@/components/product-detail";
import { cartActions, useQuote, type CartItem } from "@/lib/cart";
import { rupees } from "@/lib/format";
import type { Quote } from "@/lib/types";

export function Totals({ q }: { q: Quote }) {
  const row = (k: string, v: string, cls = "") => <div className={`flex justify-between ${cls}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
  return (
    <dl className="space-y-2 text-sm">
      {row("Items", rupees(q.subtotal))}
      {q.discount > 0 && row(q.club_offer === "birthday" ? `Birthday month (${q.club_percent}%)` : q.club_offer ? "Harvest Club price" : `Discount (${q.coupon_code})`, "-" + rupees(q.discount), "text-good")}
      {row("Delivery", q.shipping ? rupees(q.shipping) : "Free")}
      {q.gst && !q.gst_included && row("GST", rupees(q.tax))}
      {row("Total", rupees(q.total), "border-t border-line pt-3 text-base font-semibold")}
      {q.gst && q.gst_included && <div className="text-xs text-muted">Includes GST of {rupees(q.tax)}</div>}
      {q.club_note && <div className="text-xs text-muted">{q.club_note}</div>}
      {q.club_could_save > 0 && !q.club_note && <div className="mt-1 rounded-xl bg-gold-wash p-3 text-sm">Harvest Club members save {rupees(q.club_could_save)} on this cart. <Link href="/harvest-club" className="link font-semibold">See the club</Link></div>}
    </dl>
  );
}

/** `inside`: sits in another form, so it can't be a form itself. */
export function CouponBox({ q, inside }: { q: Quote | null; inside?: boolean }) {
  const [code, setCode] = useState("");
  const apply = () => { if (code.trim()) cartActions.setCoupon(code.trim().toUpperCase()); };
  const Box = inside ? "div" : "form";
  if (q?.coupon_code) return <p className="text-sm">Code {q.coupon_code} applied. <button type="button" className="link" onClick={() => cartActions.setCoupon(null)}>Remove</button></p>;
  return (
    <Box {...(inside ? {} : { onSubmit: (e: React.FormEvent) => { e.preventDefault(); apply(); } })}>
      <label htmlFor="coupon" className="mb-1 block text-sm font-medium">Coupon code</label>
      <div className="flex gap-2"><input id="coupon" className="field rounded-full! px-4! uppercase" value={code} maxLength={24} autoComplete="off" onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (inside && e.key === "Enter") { e.preventDefault(); apply(); } }} /><button type={inside ? "button" : "submit"} onClick={inside ? apply : undefined} className="pill-line min-h-10! px-5! py-1.5!">Apply</button></div>
      {q?.coupon_error && <p role="alert" className="mt-1 text-sm text-bad">{q.coupon_error}</p>}
    </Box>
  );
}

export function CartLines({ q, cart }: { q: Quote; cart: { items: CartItem[] } }) {
  const gone = cart.items.filter((i) => !q.lines.some((l) => l.variant_id === i.variant_id) && q.problems.some((p) => p.variant_id === i.variant_id));
  return (
    <>
      {gone.map((i) => <p key={i.variant_id} role="alert" className="mt-4 rounded-xl bg-warn-wash p-3 text-sm text-warn">An item in your cart is no longer sold. <button className="link" onClick={() => cartActions.setQuantity(i.variant_id, 0)}>Remove it</button></p>)}
      <ul className="divide-y divide-line">
        {q.lines.map((l) => {
          const item = cart.items.find((i) => i.variant_id === l.variant_id);
          const problem = q.problems.find((p) => p.variant_id === l.variant_id);
          if (!item) return null;
          return (
            <li key={l.variant_id} className="flex gap-3.5 py-4 sm:gap-4 sm:py-5">
              <div className="relative size-20 sm:size-24 shrink-0 overflow-hidden rounded-xl bg-sand">{l.image_url && <Image src={l.image_url} alt="" fill sizes="96px" className="object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3"><Link href={`/products/${l.slug}`} className="display leading-snug hover:underline">{l.name}</Link><p className="font-semibold tabular-nums">{rupees(l.unit * item.quantity)}</p></div>
                <p className="text-sm text-muted">{l.label}{l.mrp > l.unit && <>, <s>{rupees(l.mrp)}</s> {rupees(l.unit)}</>}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1"><Quantity value={item.quantity} max={problem ? Math.max(problem.available, 1) : 20} onChange={(n) => cartActions.setQuantity(l.variant_id, n)} name={l.name} /><button className="link min-h-9 text-sm" onClick={() => cartActions.setQuantity(l.variant_id, 0)}>Remove<span className="sr-only"> {l.name}</span></button></div>
                {problem && <p role="alert" className="mt-2 text-sm text-bad">{problem.message}{problem.members_only && <>. <Link href="/harvest-club" className="link">See the club</Link></>}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function CartView() {
  const { cart, quote: q, suggestions, error, busy } = useQuote({ suggest: true });
  if (!cart.items.length) return <div className="card border-dashed py-20 text-center"><p className="text-muted">Your cart is empty.</p><Link href="/shop" className="pill-green mt-5">Shop the harvest</Link></div>;
  if (!q) return <p role={error ? "alert" : undefined} className={`py-16 ${error ? "text-bad" : "text-muted"}`}>{error ?? "Loading your cart…"}</p>;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_24rem]">
      <div className="min-w-0 space-y-6"><div className="card px-4 sm:px-7"><CartLines q={q} cart={cart} /></div><CartSuggestions items={suggestions} cart={cart} className="card p-4 sm:p-7" /></div>
      <aside className="card space-y-6 border-gold/50 p-6 lg:sticky lg:top-32">
        <CouponBox q={q} />
        {!!q.free_shipping_over && q.shipping > 0 && q.free_shipping_over > q.subtotal - q.discount && <p className="text-sm">Add {rupees(q.free_shipping_over - (q.subtotal - q.discount))} more for free delivery.</p>}
        <div aria-busy={busy} className="recount"><Totals q={q} /></div>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        {q.problems.length ? <p className="text-sm text-bad">Fix the items marked in red to check out.</p> : <Link href="/checkout" className="pill-gold w-full">Check out</Link>}
      </aside>
    </div>
  );
}
