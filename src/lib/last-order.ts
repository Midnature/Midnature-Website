"use client";
/* Remembers only the number of the last order placed in this browser, for 60 days, so tracking it is quick.
   Seeing the order still needs the phone number. */
const KEY = "midnature-last-order";
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
export const lastOrder = {
  read(): string {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return o && /^MN\d{6}-[A-Z0-9]{6}$/.test(o.number) && Date.now() - o.at < 60 * 864e5 && sessionStorage.getItem(KEY) !== "hidden" ? o.number : "";
    } catch { return ""; }
  },
  save(number: string) { try { localStorage.setItem(KEY, JSON.stringify({ number, at: Date.now() })); sessionStorage.removeItem(KEY); } catch {} tell(); },
  hide() { try { sessionStorage.setItem(KEY, "hidden"); } catch {} tell(); },
  forget() { try { localStorage.removeItem(KEY); } catch {} tell(); },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
