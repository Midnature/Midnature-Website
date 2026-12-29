"use client";
import { AnimatePresence, MotionConfig } from "framer-motion";
import * as m from "framer-motion/m";
import { X } from "lucide-react";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CartSuggestions } from "@/components/cart-suggestions";
import { CartLines } from "@/components/cart-view";
import { cartActions, useDrawer, useQuote } from "@/lib/cart";
import { rupees } from "@/lib/format";

function Contents() {
  const { cart, quote: q, suggestions, error, busy } = useQuote({ suggest: true });
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const first = useRef(path);
  useEffect(() => { if (path !== first.current) cartActions.open(false); }, [path]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cartActions.open(false);
      if (e.key !== "Tab") return;
      const all = [...(ref.current?.querySelectorAll<HTMLElement>("a[href]:not([tabindex='-1']), button:not(:disabled), input, [tabindex='0']") ?? [])];
      const [a, z] = [all[0], all[all.length - 1]];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === ref.current)) { e.preventDefault(); z?.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus(); }
    };
    document.addEventListener("keydown", key);
    document.documentElement.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.documentElement.style.overflow = ""; before?.focus(); };
  }, []);
  const left = q?.free_shipping_over ? q.free_shipping_over - (q.subtotal - q.discount) : 0;
  return (
    <m.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Your cart" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.4, ease: [0.22, 0.8, 0.3, 1] }}
      className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l-4 border-gold bg-cream outline-none">
      <div className="flex items-center justify-between border-b border-line px-5 py-3 sm:py-4"><h2 className="display text-xl">Your cart{count > 0 && <span className="ml-2 rounded-full bg-gold-wash px-2.5 py-1 align-middle font-sans text-xs font-bold text-honey">{count} {count === 1 ? "item" : "items"}</span>}</h2><button className="-mr-2 rounded-full p-2.5 hover:bg-gold-wash" onClick={() => cartActions.open(false)}><X aria-hidden /><span className="sr-only">Close cart</span></button></div>
      {!cart.items.length ? (
        <div className="grid flex-1 place-content-center gap-5 p-6 text-center"><p className="text-muted">Nothing in here yet.</p><Link href="/shop" className="pill-green" onClick={() => cartActions.open(false)}>Shop the harvest</Link></div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5">
            {q ? <><CartLines q={q} cart={cart} /><CartSuggestions items={suggestions} cart={cart} className="border-t border-line pt-4 pb-5" /></> : <p className={`py-8 ${error ? "text-bad" : "text-muted"}`}>{error ?? "Loading your cart…"}</p>}
          </div>
          {q && (
            <div className="border-t border-line bg-white p-5 max-sm:py-4">
              {!!q.free_shipping_over && (
                <div className="mb-3 text-sm"><p>{left > 0 ? <>Add <strong>{rupees(left)}</strong> more for free delivery</> : "You've got free delivery"}</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand"><m.div className="h-full rounded-full bg-gold" animate={{ width: `${Math.min(100, ((q.subtotal - q.discount) / q.free_shipping_over) * 100)}%` }} /></div></div>
              )}
              <p aria-busy={busy} className="recount flex justify-between text-lg font-bold"><span>Items</span><span className="tabular-nums">{rupees(q.subtotal)}</span></p>
              <p className="mb-3 text-sm text-muted">Delivery and coupons are worked out next.</p>
              <div className="grid grid-cols-2 gap-3"><Link href="/cart" className="pill-line px-4!" onClick={() => cartActions.open(false)}>View cart</Link><Link href="/checkout" className="pill-gold px-4!" onClick={() => cartActions.open(false)}>Check out</Link></div>
            </div>
          )}
        </>
      )}
    </m.div>
  );
}

export function CartDrawer() {
  const open = useDrawer();
  return (
    <MotionConfig reducedMotion="user"><AnimatePresence>
      {open && <div className="fixed inset-0 z-50"><m.div className="absolute inset-0 bg-brand-dark/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => cartActions.open(false)} /><Contents /></div>}
    </AnimatePresence></MotionConfig>
  );
}
