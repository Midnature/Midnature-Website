"use client";
import { Star } from "lucide-react";
import Image from "next/image";
import { useId, useLayoutEffect, useRef, useState } from "react";

export const Stars5 = ({ rating = 5, only, size = 15 }: { rating?: number; only?: boolean; size?: number }) =>
  only === undefined ? <span className="flex gap-0.5" role="img" aria-label={`${rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden size={size} className={n <= rating ? "fill-gold text-gold" : "text-line"} />)}</span>
    : <Star aria-hidden size={size} className={only ? "fill-gold text-gold" : "text-muted/50"} />;

export type Review = { id: string; display_name: string; location: string | null; rating: number; body: string; image_url: string | null; product?: string };
/** Two lines first, the rest when asked. */
export function ReviewCard({ r }: { r: Review }) {
  const [open, setOpen] = useState(false), [long, setLong] = useState(false), text = useRef<HTMLParagraphElement>(null), id = useId();
  useLayoutEffect(() => { const el = text.current; if (el && !open) setLong(el.scrollHeight > el.clientHeight + 2); }, [open]);
  return (
    <article className="card flex h-full gap-3.5 p-4">
      <div className="min-w-0 flex-1"><Stars5 rating={r.rating} />
        <p ref={text} id={id} className={`mt-2 text-[0.95rem] leading-relaxed break-words ${open ? "" : "line-clamp-2"}`}>{r.body}</p>
        {(long || open) && <button className="link text-sm text-honey" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? "Show less" : "Read more"}</button>}
        <p className="mt-2 text-sm"><strong className="font-semibold">{r.display_name}</strong>{r.location && <span className="text-muted">, {r.location}</span>}<span className="block text-xs text-muted">Bought {r.product ?? "this"}</span></p>
      </div>
      {r.image_url && <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-sand"><Image src={r.image_url} alt={`Photo from ${r.display_name}`} fill sizes="80px" className="object-cover" /></span>}
    </article>
  );
}
