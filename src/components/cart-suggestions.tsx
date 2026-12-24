"use client";
import { Check, Plus } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import Link from "@/components/link";
import { cartActions, type CartItem } from "@/lib/cart";
import { rupees } from "@/lib/format";
import type { Suggestion } from "@/lib/types";

/** "Forgot something?": things that go with the cart, added with one tap. Hidden when nothing suitable is in stock. */
export function CartSuggestions({ items, cart, className = "" }: { items: Suggestion[]; cart: { items: CartItem[] }; className?: string }) {
  const [added, setAdded] = useState("");
  const list = items.filter((s) => !cart.items.some((i) => i.variant_id === s.variant_id));
  return (
    <>
      <p role="status" className="sr-only">{added && `${added} added to your cart`}</p>
      {list.length > 0 && (
        <section aria-labelledby="forgot" className={className}>
          <h3 id="forgot" className="display text-lg">Forgot something? Buy more</h3>
          <p className="mt-0.5 text-sm text-muted">Goes well with what you&apos;ve picked.</p>
          <ul aria-label="Suggestions" tabIndex={0} className="rail mt-3 gap-3! pb-2!">
            {list.map((s) => (
              <li key={s.variant_id} className="flex w-37 shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-white">
                <Link href={`/products/${s.slug}`} tabIndex={-1} aria-hidden="true" className="relative block aspect-[5/4] bg-sand">
                  {s.image_url && <Image src={s.image_url} alt="" fill sizes="148px" className="object-cover" />}
                  {s.mrp > s.price && <span className="absolute top-2 left-2 rounded-md bg-gold px-1.5 py-0.5 text-[0.68rem] font-bold text-brand-dark">Save {rupees(s.mrp - s.price)}</span>}
                </Link>
                <div className="flex flex-1 flex-col p-2.5">
                  {s.pair && <p className="text-[0.7rem] font-semibold tracking-wide text-honey uppercase">Honey pair</p>}
                  <Link href={`/products/${s.slug}`} className="line-clamp-2 text-sm leading-snug font-semibold hover:underline">{s.name}</Link>
                  <p className="text-xs text-muted">{s.label}</p>
                  <p className="mt-auto pt-1.5 text-sm font-bold tabular-nums">{rupees(s.price)}{s.mrp > s.price && <s className="ml-1.5 text-xs font-normal text-muted"><span className="sr-only">MRP </span>{rupees(s.mrp)}</s>}</p>
                  <button className="mt-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-leaf" onClick={() => { cartActions.add(s.variant_id, 1); setAdded(s.name); }}><Plus aria-hidden size={15} className="text-gold" />Add<span className="sr-only"> {s.name} to cart</span></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {added && <p aria-hidden="true" className="mt-3 flex items-center gap-1.5 text-sm font-medium text-good"><Check size={16} />{added} added</p>}
    </>
  );
}
