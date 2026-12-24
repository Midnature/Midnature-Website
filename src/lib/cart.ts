"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Quote, Suggestion } from "@/lib/types";

export type CartItem = { variant_id: string; quantity: number };
type Cart = { items: CartItem[]; coupon: string | null };
const KEY = "midnature-cart";
const EMPTY: Cart = { items: [], coupon: null };
let cart: Cart = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function read(): Cart {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "");
    if (Array.isArray(c.items)) return { items: c.items.filter((i: CartItem) => typeof i.variant_id === "string" && i.quantity > 0), coupon: c.coupon ?? null };
  } catch {}
  return EMPTY;
}
function set(next: Cart) {
  cart = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const other = (e: StorageEvent) => { if (e.key === KEY) { cart = read(); l(); } };
  window.addEventListener("storage", other);
  return () => { listeners.delete(l); window.removeEventListener("storage", other); };
}
const snapshot = () => {
  if (!loaded) { cart = read(); loaded = true; }
  return cart;
};

let drawer = false;
const drawerListeners = new Set<() => void>();
export const useDrawer = () => useSyncExternalStore((l) => { drawerListeners.add(l); return () => drawerListeners.delete(l); }, () => drawer, () => false);

export const useCart = () => useSyncExternalStore(subscribe, snapshot, () => EMPTY);
export const cartActions = {
  add(variant_id: string, quantity: number) {
    const c = snapshot();
    const had = c.items.find((i) => i.variant_id === variant_id);
    set({ ...c, items: had ? c.items.map((i) => (i === had ? { ...i, quantity: Math.min(20, i.quantity + quantity) } : i)) : [...c.items, { variant_id, quantity }] });
  },
  setQuantity(variant_id: string, quantity: number) {
    const c = snapshot();
    set({ ...c, items: quantity < 1 ? c.items.filter((i) => i.variant_id !== variant_id) : c.items.map((i) => (i.variant_id === variant_id ? { ...i, quantity } : i)) });
  },
  setCoupon: (coupon: string | null) => set({ ...snapshot(), coupon }),
  clear: () => set(EMPTY),
  open(on: boolean) { drawer = on; drawerListeners.forEach((l) => l()); },
};

/** Live prices, stock and totals from the server for whatever is in the cart. `suggest` also asks what goes with it. */
export function useQuote(who: { email?: string; phone?: string; state?: string; suggest?: boolean } = {}) {
  const c = useCart();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [tick, setTick] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const suggestedFor = useRef("");
  const { email, phone, state, suggest = false } = who;
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true);
      // Asked again only when a different thing is in the cart, not for every change of quantity.
      const about = c.items.map((i) => i.variant_id).sort().join();
      const ask = suggest && about !== suggestedFor.current;
      try {
        const res = await fetch("/api/cart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...c, email, phone, state, suggest: ask }), signal: abort.signal });
        const json = await res.json();
        if (res.ok) { setQuote(json); setError(null); if (ask) { suggestedFor.current = about; setSuggestions(json.suggestions ?? []); } } else setError(json.error);
        setBusy(false);
      } catch {
        if (!abort.signal.aborted) { setError("We can't load prices right now. Check your connection."); setBusy(false); }
      }
    }, 150);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [c, email, phone, state, suggest, tick]);
  return { cart: c, quote, suggestions, error, busy, refresh: () => setTick((t) => t + 1) };
}
