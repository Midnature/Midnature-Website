"use client";
import { PackageSearch, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { TrackForm } from "@/components/track-form";
import { lastOrder } from "@/lib/last-order";

/** Notes the number of a real order when its page opens, so the home page can offer to track it. */
export function RememberOrder({ number }: { number: string }) {
  useEffect(() => lastOrder.save(number), [number]);
  return null;
}

/** Home page: someone who ordered from this browser can check on it. The phone number is still needed. */
export function LastOrder() {
  const number = useSyncExternalStore(lastOrder.subscribe, lastOrder.read, () => "");
  const [open, setOpen] = useState(false);
  if (!number) return null;
  return (
    <section aria-label="Your last order" className="fixed bottom-4 left-4 z-30 w-[min(22rem,calc(100vw-6.5rem))] overflow-hidden rounded-2xl border border-gold bg-white shadow-[0_18px_40px_-16px_rgba(16,52,42,0.55)] has-[form]:w-[min(24rem,calc(100vw-2rem))]">
      <div className="forest flex items-center gap-3 px-4 py-3 text-white"><PackageSearch aria-hidden size={20} className="shrink-0 text-gold" /><div className="min-w-0 flex-1"><p className="font-semibold">Track your order</p><p className="truncate text-xs text-white/80">{number}</p></div><button aria-label="Close" className="-mr-2 rounded-full p-2 hover:bg-white/15" onClick={() => lastOrder.hide()}><X aria-hidden size={18} /></button></div>
      {open ? <div className="max-h-[60svh] overflow-y-auto p-4"><p className="mb-3 text-sm text-muted">Enter the phone number you ordered with, so only you can see it.</p><TrackForm number={number} /><button className="link mt-4 mb-1 block text-sm text-muted" onClick={() => lastOrder.forget()}>Forget this order on this device</button></div>
        : <div className="flex items-center justify-between gap-3 p-3"><p className="text-sm">See where it is.</p><button className="btn-main" onClick={() => setOpen(true)}>Track</button></div>}
    </section>
  );
}
