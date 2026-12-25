"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart, cartActions } from "@/lib/cart";
import { rupees } from "@/lib/format";
import { lastOrder } from "@/lib/last-order";
import { WELCOME_KEY as KEY } from "@/lib/welcomed";

export type Offer = { code: string; percent: number; min_order: number; max_discount: number | null; ends_at: string | null; open: boolean };
const REST = 30 * 864e5;
const seen = () => { try { return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < REST; } catch { return true; } }; // can't remember a "no", so don't ask
const remember = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };

/** Once, 3.5 seconds after the home page opens. The server decides who gets the discount: this only fills in the code. */
export function WelcomeOffer({ o }: { o: Offer }) {
  const box = useRef<HTMLDialogElement>(null), router = useRouter(), cart = useCart();
  const [used, setUsed] = useState(false);
  const applied = cart.coupon === o.code;
  useEffect(() => {
    if (applied || seen() || lastOrder.read() || /-auth-token/.test(document.cookie)) return; // has it already, said no, ordered before, or has an account
    let t: ReturnType<typeof setTimeout>;
    // Waits its turn if the cart, the menu or the chat is open.
    const show = () => { if (document.querySelector("dialog[open], [role=dialog]") || document.hidden || document.activeElement?.matches("input, textarea")) t = setTimeout(show, 4000); else { box.current?.showModal(); remember(); } };
    t = setTimeout(show, 3500);
    return () => clearTimeout(t);
  }, [applied]);
  const close = () => box.current?.close();
  return (
    <dialog ref={box} aria-labelledby="welcome-title" onClick={(e) => { if (e.target === e.currentTarget) close(); }} className="m-auto w-[min(27rem,calc(100vw-2rem))] max-h-[calc(100svh-2rem)] overflow-y-auto rounded-3xl border border-gold bg-white p-0 text-ink shadow-2xl backdrop:bg-brand-dark/60">
      <div className="forest relative overflow-hidden px-6 pt-10 pb-8 text-center text-white">
        <button aria-label="Close" onClick={close} className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-white/15 hover:bg-white/25"><X aria-hidden size={20} /></button>
        <svg aria-hidden viewBox="0 0 120 60" className="mx-auto h-12 text-gold"><path d="M60 4 78 14v20L60 44 42 34V14zM22 26l14 8v16l-14 8-14-8V34zM98 26l14 8v16l-14 8-14-8V34z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /></svg>
        <h2 id="welcome-title" className="mt-3 font-serif text-2xl font-bold">Welcome to MIDNATURE!</h2>
      </div>
      <div className="px-6 pt-6 pb-7 text-center"><p className="display text-[1.7rem] leading-tight">Enjoy {o.percent}% OFF Your First Order</p>
        <p className="mt-3 text-sm text-muted">Code <strong className="text-ink">{o.code}</strong>{o.min_order > 0 && `, on orders over ${rupees(o.min_order)}`}{o.max_discount ? `, up to ${rupees(o.max_discount)} off` : ""}. {o.open ? "It comes off in your cart." : "You can use it as soon as ordering opens."}</p>
        <button autoFocus className="pill-gold mt-5 w-full" disabled={used} onClick={() => { setUsed(true); cartActions.setCoupon(o.code); close(); router.push("/shop"); }}>Shop with {o.percent}% off</button>
        <button className="link mt-3 text-sm text-muted" onClick={close}>No thanks</button></div>
    </dialog>
  );
}
