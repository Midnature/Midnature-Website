"use client";
import { Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export type UgcVideo = { id: string; title: string; caption: string | null; video_url: string; poster_url: string | null; duration_seconds: number };
/** Shows a still picture until it is tapped, so no video is loaded before someone wants it. */
export function VideoCard({ v }: { v: UgcVideo }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLVideoElement>(null), box = useRef<HTMLElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!on) return;
    const quiet = (e: Event) => { if ((e as CustomEvent).detail !== v.id) ref.current?.pause(); };
    window.addEventListener("mn-video", quiet);
    // Scrolled out of sight: stop talking.
    const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) ref.current?.pause(); }, { threshold: 0.2 });
    if (box.current) seen.observe(box.current);
    return () => { window.removeEventListener("mn-video", quiet); seen.disconnect(); };
  }, [on, v.id]);
  const time = `0:${String(Math.min(59, Math.max(1, Math.round(v.duration_seconds)))).padStart(2, "0")}`;
  return (
    <figure ref={box} className="flex h-full flex-col">
      <div className="forest relative aspect-[9/16] overflow-hidden rounded-2xl">
        {on ? broken ? <p className="absolute inset-0 grid place-items-center p-5 text-center text-sm text-white">This video can&apos;t play in your browser.</p> : <video ref={ref} src={v.video_url} poster={v.poster_url ?? undefined} controls autoPlay playsInline preload="none" onPlay={() => window.dispatchEvent(new CustomEvent("mn-video", { detail: v.id }))} onError={() => setBroken(true)} className="absolute inset-0 size-full object-contain"><track kind="captions" /></video>
          : <button className="group absolute inset-0 size-full focus-visible:-outline-offset-4" onClick={() => setOn(true)} aria-label={`Play ${v.title}, ${time}`}>
              {v.poster_url && <Image src={v.poster_url} alt="" fill loading="lazy" sizes="(min-width: 640px) 240px, 58vw" className="object-cover" />}
              <span className="absolute inset-0 bg-linear-to-t from-brand-dark/60 to-transparent" /><span className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-white/90 text-brand transition-transform group-hover:scale-105"><Play aria-hidden size={24} className="ml-1 fill-current" /></span>
              <span aria-hidden className="absolute right-3 bottom-3 rounded-full bg-brand-dark/80 px-2 py-0.5 text-xs text-white tabular-nums">{time}</span></button>}
      </div>
      <figcaption className="mt-3"><strong className="block leading-snug">{v.title}</strong>{v.caption && <span className="mt-0.5 block text-sm text-muted">{v.caption}</span>}</figcaption>
    </figure>
  );
}
