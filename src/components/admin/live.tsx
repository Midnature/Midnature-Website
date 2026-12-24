"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Fetches the page's data again every few seconds while the tab is in view. */
export function Live({ every = 5000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) router.refresh(); }, every); return () => clearInterval(t); }, [router, every]);
  return null;
}
/** Keeps the newest message in view. */
export function ToBottom({ on }: { on: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const box = ref.current?.parentElement; if (box) box.scrollTop = box.scrollHeight; }, [on]);
  return <div ref={ref} />;
}
