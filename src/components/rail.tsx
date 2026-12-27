"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A row that swipes on touch and has arrows for everyone else. `brick` lays it in two rows, the lower one half a card along. */
export function Rail({ children, label, head, brick }: { children: ReactNode; label: string; head: ReactNode; brick?: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  useEffect(() => {
    const el = ref.current!;
    const read = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", read); ro.disconnect(); };
  }, []);
  const move = (d: number) => ref.current!.scrollBy({ left: d * ref.current!.clientWidth * 0.8 });
  const btn = "grid size-12 place-items-center rounded-full border border-line bg-white text-brand transition-colors hover:border-gold hover:bg-gold-wash disabled:opacity-35";
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-5 sm:mb-8">
        {head}
        {!(edge.start && edge.end) && <div className="hidden gap-2.5 sm:flex"><button className={btn} disabled={edge.start} onClick={() => move(-1)} aria-label={`Previous ${label}`}><ChevronLeft aria-hidden /></button><button className={btn} disabled={edge.end} onClick={() => move(1)} aria-label={`More ${label}`}><ChevronRight aria-hidden /></button></div>}
      </div>
      <ul ref={ref} aria-label={label} tabIndex={0} className={brick ? "rail brick" : "rail"}>{children}</ul>
    </>
  );
}
