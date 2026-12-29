"use client";
import { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useSyncExternalStore, useTransition } from "react";

/* "We heard you": from the moment a link or button starts opening a page until that page is on screen. */
let waiting = 0;
const listeners = new Set<() => void>();
const count = (n: number) => { waiting += n; listeners.forEach((l) => l()); };
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Counts as one wait for as long as `on` is true, and never longer than whoever asked is there. */
function useWait(on: boolean) {
  useEffect(() => { if (!on) return; count(1); return () => count(-1); }, [on]);
}

/** Sits inside every link (components/link.tsx). The mark lets the link itself dim: see globals.css. */
export function Going() {
  const { pending } = useLinkStatus();
  useWait(pending);
  return pending ? <span hidden data-going /> : null;
}

/** For buttons that open a page. `pending` is true until it is there. */
export function useGo() {
  const router = useRouter(), [pending, start] = useTransition();
  useWait(pending);
  return { pending, go: useCallback((href: string) => start(() => router.push(href)), [router]) };
}

/** The thin gold line along the top, on every page. */
export function GoingBar() {
  const on = useSyncExternalStore(listen, () => waiting > 0, () => false);
  return <div role="status">{on && <><div aria-hidden className="going" /><span className="sr-only">Loading</span></>}</div>;
}
