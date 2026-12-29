"use client";
import Image from "next/image";
import { useGo } from "@/components/going";
import { useState } from "react";
import { ChevronDown, Minus, Play, Plus } from "lucide-react";
import { NoPhoto, Price, percentOff } from "@/components/product-card";
import { NotifyMe } from "@/components/small-forms";
import Link from "@/components/link";
import { cartActions } from "@/lib/cart";
import { memberPrice } from "@/lib/club-price";
import { rupees } from "@/lib/format";
import type { Variant } from "@/lib/catalog";

export function ProductGallery({ images, video, name }: { images: { url: string; alt: string }[]; video: string | null; name: string }) {
  const [at, setAt] = useState(0);
  const showVideo = video && at === images.length;
  return (
    <div>
      <div className="relative aspect-[6/5] overflow-hidden rounded-3xl border border-line bg-sand">
        {showVideo ? <video key={video} src={video} controls autoPlay muted playsInline className="absolute inset-0 size-full object-contain" /> : images[at] && <Image src={images[at].url} alt={images[at].alt || name} fill preload={at === 0} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />}
        {!images.length && !video && <NoPhoto name={name} className="text-2xl sm:text-3xl" />}
      </div>
      {images.length + (video ? 1 : 0) > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {images.map((im, i) => <button key={im.url} onClick={() => setAt(i)} aria-label={`Show image ${i + 1}`} aria-pressed={at === i} className="relative size-16 overflow-hidden rounded-xl bg-sand aria-pressed:outline-2 aria-pressed:outline-gold"><Image src={im.url} alt="" fill sizes="80px" className="object-cover" /></button>)}
          {video && <button onClick={() => setAt(images.length)} aria-label="Play video" aria-pressed={!!showVideo} className="grid size-16 place-items-center rounded-xl bg-brand text-gold aria-pressed:outline-2 aria-pressed:outline-gold"><Play aria-hidden /></button>}
        </div>
      )}
    </div>
  );
}

export function Quantity({ value, max, onChange, name }: { value: number; max: number; onChange: (n: number) => void; name: string }) {
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-white">
      <button type="button" className="p-2.5 disabled:opacity-30" disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label={`One fewer ${name}`}><Minus aria-hidden size={16} /></button>
      <span className="w-8 text-center tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="p-2.5 disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`One more ${name}`}><Plus aria-hidden size={16} /></button>
    </div>
  );
}

export function ProductBuy({ variants, soon, productId, name, club }: { variants: Variant[]; soon: string[]; productId: string; name: string; club?: { percent?: number; only?: string } }) {
  const { go, pending } = useGo();
  const [id, setId] = useState((variants.find((v) => v.available > 0) ?? variants[0]).id);
  const [n, setN] = useState(1);
  const v = variants.find((x) => x.id === id)!;
  const max = Math.min(20, v.available), options = variants.length + soon.length;
  const pick = (x: string) => { setId(x); setN(1); };
  return (
    <div className="mt-6 rounded-3xl border border-gold/40 bg-white p-5 sm:mt-7 sm:p-7">
      <div className="flex flex-wrap items-center gap-3"><Price price={v.price_paise} mrp={v.mrp_paise} size="text-4xl" />{v.mrp_paise > v.price_paise && <span className="rounded-full bg-good-wash px-3 py-1 text-sm font-bold text-good">{percentOff(v.price_paise, v.mrp_paise)}% off, save {rupees(v.mrp_paise - v.price_paise)}</span>}</div>
      {club?.only ? <p className="mt-4 rounded-xl bg-gold-wash p-3.5 text-sm">{club.only} Sign in with your member account to check out. <Link href="/harvest-club" className="link font-semibold">See the club</Link></p>
        : !!club?.percent && memberPrice(v, club.percent) < v.price_paise && <p className="mt-3 text-sm"><strong className="text-good">{rupees(memberPrice(v, club.percent))}</strong> for <Link href="/harvest-club" className="link">Harvest Club members</Link></p>}
      {options > 1 && (
        <label className="mt-5 block sm:hidden"><span className="mb-2 block font-semibold">Size</span>
          <span className="relative block">
            <select className="field appearance-none pr-11! font-semibold" value={id} onChange={(e) => pick(e.target.value)}>
              {variants.map((x) => <option key={x.id} value={x.id}>{x.label}, {rupees(x.price_paise)}{x.available <= 0 ? " (out of stock)" : ""}</option>)}
              {soon.map((s) => <option key={s} disabled>{s} (coming soon)</option>)}
            </select>
            <ChevronDown aria-hidden size={19} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-honey" />
          </span>
        </label>
      )}
      <fieldset className={`mt-6 ${options > 1 ? "max-sm:hidden" : ""}`}><legend className="mb-2.5 font-semibold">Size</legend>
        <div className="flex flex-wrap gap-2.5">
          {variants.map((x) => (
            <label key={x.id} className="rounded-xl border border-line bg-sand px-5 py-2.5 font-semibold transition-colors hover:border-gold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-gold">
              <input type="radio" name="size" value={x.id} checked={x.id === id} onChange={() => pick(x.id)} className="sr-only" />{x.label}{x.available <= 0 && <span className="font-normal"> (out of stock)</span>}
            </label>
          ))}
          {soon.map((s) => <span key={s} className="rounded-xl border border-dashed border-line px-5 py-2.5 text-muted">{s} <span className="text-sm">(coming soon)</span></span>)}
        </div>
      </fieldset>
      {v.available > 0 ? (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-[auto_1fr_1fr]">
            <div className="col-span-2 xl:col-span-1"><Quantity value={n} max={max} onChange={setN} name="to add" /></div>
            <button className="pill-green px-4!" onClick={() => { cartActions.add(v.id, n); cartActions.open(true); }}>Add to cart</button>
            <button className="pill-gold px-4!" onClick={() => { cartActions.add(v.id, n); go("/checkout"); }} aria-busy={pending}>Buy now</button>
          </div>
          {v.available <= 5 && <p className="mt-3 text-sm font-medium text-warn">Only {v.available} left</p>}
        </>
      ) : <div className="mt-6 max-w-sm"><NotifyMe productId={productId} name={name} out /></div>}
    </div>
  );
}
