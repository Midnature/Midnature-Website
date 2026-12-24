"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { newsMark } from "@/lib/news";

/** Fetches the page's data again every few seconds while the tab is in view. With "news", it first asks that small
    address whether anything changed, and fetches only then. Once a minute it fetches anyway, in case. */
export function Live({ every = 5000, news }: { every?: number; news?: string }) {
  const router = useRouter();
  useEffect(() => {
    let last: string | null = null, at = Date.now(), busy = false;
    const t = setInterval(async () => {
      if (document.hidden || busy) return;
      busy = true;
      const mark = news ? await newsMark(news) : null;
      busy = false;
      if (mark && mark === last && Date.now() - at < 60000) return;
      last = mark; at = Date.now(); // the mark was read before the page is, so nothing can slip in between
      router.refresh();
    }, every);
    return () => clearInterval(t);
  }, [router, every, news]);
  return null;
}
/** Keeps the newest message in view. */
export function ToBottom({ on }: { on: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const box = ref.current?.parentElement; if (box) box.scrollTop = box.scrollHeight; }, [on]);
  return <div ref={ref} />;
}
