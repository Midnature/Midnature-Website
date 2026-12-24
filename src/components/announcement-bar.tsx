"use client";
import Link from "@/components/link";
import { useEffect, useState } from "react";
import { contrast } from "@/lib/contrast";

type Item = { id: string; label: string | null; message: string; code: string | null; link_url: string | null; link_label: string | null };

/** The scrolling strip at the very top. */
export function Marquee({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  // repeated enough to fill any screen, then doubled so the loop has no seam
  const half = Array.from({ length: Math.ceil(10 / lines.length) }, () => lines).flat();
  return (
    <div className="marquee-box overflow-hidden bg-brand py-2.5 text-white">
      <ul className="sr-only">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <div aria-hidden="true" className="marquee flex w-max">
        {[...half, ...half].map((l, i) => <span key={i} className={`flex items-center gap-3 pr-12 text-[0.8rem] font-semibold tracking-wide whitespace-nowrap uppercase ${i % lines.length === lines.length - 1 ? "text-gold-light" : ""}`}><span className="size-1.5 rounded-full bg-gold" />{l}</span>)}
      </div>
    </div>
  );
}

function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="mx-1 rounded border border-current px-2 leading-6 font-bold tracking-wide hover:underline" title="Copy code" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }}>
      {copied ? "Copied" : code}<span className="sr-only"> (copy code)</span>
    </button>
  );
}

/** Offers above the navigation. More than one takes turns, pausing while someone reads or tabs to it. */
export function AnnouncementBar({ items, background, color }: { items: Item[]; background: string; color: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (items.length < 2 || paused) return;
    const t = setInterval(() => setI((n) => n + 1), 6000);
    return () => clearInterval(t);
  }, [items.length, paused]);
  const a = items[i % items.length];
  // Gold only where it can be read on the colour the shop chose.
  const gold = contrast(background, "#e6c981") >= 4.5;
  if (!a) return null;
  return (
    <div role="region" aria-label="Offers" style={{ background, color }} className="px-4 py-2 text-center text-[0.92rem] leading-8"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {a.label && <strong className="mr-2.5 font-bold tracking-wide uppercase" style={gold ? { color: "#e6c981" } : undefined}>{a.label}</strong>}
      <span className="font-medium">{a.message}</span>{a.code && <Code code={a.code} />}
      {a.link_url && <Link href={a.link_url} className="ml-3 inline-block rounded-full bg-gold px-4 text-sm leading-7 font-semibold text-brand-dark transition-colors hover:bg-gold-light">{a.link_label || "Shop now"}</Link>}
    </div>
  );
}
