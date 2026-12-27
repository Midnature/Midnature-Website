"use client";
import type { ReactNode } from "react";
import { cartActions } from "@/lib/cart";

/** Puts several jars in the cart at once. Buying them is still the shopper's own checkout. */
export function AddItems({ items, children, className, ready }: { items: { variant_id: string; quantity: number }[]; children: ReactNode; className?: string; ready: boolean }) {
  return <><button type="button" className={className} disabled={!ready} onClick={() => { items.forEach((i) => cartActions.add(i.variant_id, i.quantity)); cartActions.open(true); }}>{children}</button>{!ready && <p className="mt-2 text-sm text-muted">Something in it is out of stock right now.</p>}</>;
}
