"use client";
import { ChevronDown, ShoppingBag, Star, Zap } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { useGo } from "@/components/going";
import { useState } from "react";
import { Drawing } from "@/components/drawing";
import { NotifyMe } from "@/components/small-forms";
import { cartActions } from "@/lib/cart";
import { rupees } from "@/lib/format";
import type { Product, Rating } from "@/lib/catalog";

export const percentOff = (price: number, mrp: number) => Math.floor(((mrp - price) * 100) / mrp);

export function Price({ price, mrp, size = "text-2xl" }: { price: number; mrp: number; size?: string }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2.5">
      <span className={`font-bold text-brand ${size}`}>{rupees(price)}</span>
      {mrp > price && <s className="text-[0.95rem] text-muted"><span className="sr-only">MRP </span>{rupees(mrp)}</s>}
    </span>
  );
}

export const Stars = ({ rating }: { rating: Rating }) => (
  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-good-wash px-2.5 py-1 text-xs font-bold text-brand"><Star aria-hidden size={13} className="fill-gold text-gold" />{rating.average.toFixed(1)}<span className="sr-only"> out of 5, from {rating.count} buyer reviews</span></span>
);

/** Stands in until there is a real photo. It never pretends to be one. */
export const NoPhoto = ({ name, className = "" }: { name: string; className?: string }) => (
  <span className={`relative grid h-full place-items-center overflow-hidden bg-gold-wash px-4 pb-[12%] text-center font-serif font-bold text-brand ${className}`}><span className="relative">{name}</span><Drawing name="grass" className="inset-x-0 -bottom-1 h-1/2 w-full opacity-25" /></span>
);

export function ProductCard({ product: p, rating }: { product: Product; rating?: Rating }) {
  const { go, pending } = useGo();
  const [id, setId] = useState((p.variants.find((v) => v.available > 0) ?? p.variants[0])?.id);
  const v = p.variants.find((x) => x.id === id);
  const img = p.images[0];
  const soon = p.status === "coming_soon" || !v;
  const out = !soon && v.available <= 0;
  const save = v ? v.mrp_paise - v.price_paise : 0;
  const href = `/products/${p.slug}`;
  return (
    <article className="card group flex h-full flex-col overflow-hidden transition-[border-color,box-shadow] duration-300 hover:border-gold/70 hover:shadow-[0_18px_40px_-22px_rgba(16,52,42,0.45)]">
      <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block aspect-[6/5] overflow-hidden bg-sand">
        {img ? <Image src={img.url} alt="" fill sizes="(min-width: 1280px) 22rem, (min-width: 640px) 45vw, 62vw" className="object-cover transition-transform duration-700 ease-soft group-hover:scale-[1.05]" />
          : <NoPhoto name={p.name} className="text-lg sm:text-xl" />}
        <span className="absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-1 sm:inset-x-3 sm:top-3">
        {(p.badge || soon) && <span className="rounded-md bg-brand px-2 py-0.5 text-[0.62rem] font-bold tracking-wide text-gold-light uppercase sm:px-2.5 sm:py-1 sm:text-[0.72rem]">{soon ? "Coming soon" : p.badge}</span>}
        {save > 0 && !soon && <span className="ml-auto rounded-md bg-gold px-2 py-0.5 text-[0.68rem] font-bold text-brand-dark sm:px-2.5 sm:py-1 sm:text-[0.75rem]">{percentOff(v.price_paise, v.mrp_paise)}% off</span>}</span>
      </Link>
      <div className="flex flex-1 flex-col p-3 sm:p-5 lg:p-6">
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:min-h-6">
          <p className="text-[0.68rem] font-semibold sm:text-[0.78rem] tracking-wide text-moss uppercase">{p.origin}</p>
          {rating ? <Stars rating={rating} /> : save > 0 && <span className="hidden shrink-0 rounded-full bg-good-wash px-2.5 py-1 text-xs font-bold text-good sm:inline">Save {rupees(save)}</span>}
        </div>
        {p.tagline && <p className="mt-1 font-serif text-xs text-honey italic sm:text-sm">{p.tagline}</p>}
        <h3 className="display mt-1 text-base leading-snug sm:mt-1.5 sm:text-[1.3rem]"><Link href={href} className="decoration-gold decoration-2 underline-offset-4 hover:underline">{p.name}</Link></h3>
        {p.short_description && <p className="mt-1 hidden text-[0.95rem] text-muted sm:block">{p.short_description}</p>}
        <div className="mt-auto pt-3 sm:pt-4">
          {soon ? <NotifyMe productId={p.id} name={p.name} /> : (
            <>
              {p.variants.length > 1 && (
                <label className="relative block sm:hidden"><span className="sr-only">Size of {p.name}</span>
                  {/* 16 px text, or iPhones zoom in when it is tapped. */}
                  <select className="field appearance-none truncate rounded-xl! py-2! pr-8! pl-3! text-base font-semibold" value={id} onChange={(e) => setId(e.target.value)}>
                    {p.variants.map((x) => <option key={x.id} value={x.id}>{x.label.split(" (")[0]}{x.id !== id && x.available <= 0 ? " (out of stock)" : ""}</option>)}
                  </select>
                  <ChevronDown aria-hidden size={17} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-honey" />
                </label>
              )}
              <fieldset className={`grid gap-1.5 sm:gap-2 ${p.variants.length > 1 ? "max-sm:hidden" : ""} ${p.variants.length > 3 ? "grid-cols-2" : "auto-cols-fr grid-flow-col"}`}><legend className="sr-only">Size of {p.name}</legend>
                {p.variants.slice(0, 4).map((x) => (
                  <label key={x.id} className="grid min-h-9 place-items-center rounded-xl border border-line bg-sand px-1 text-center text-[0.76rem] sm:min-h-10 sm:px-2 sm:text-[0.85rem] font-semibold transition-colors hover:border-gold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-gold">
                    <input type="radio" className="sr-only" name={`size-${p.id}`} checked={x.id === id} onChange={() => setId(x.id)} />{x.label.split(" (")[0]}
                  </label>
                ))}
              </fieldset>
              {p.coming_sizes.length > 0 && <p className="mt-2 text-xs text-muted">Coming in {p.coming_sizes.map((s) => s.split(" (")[0].replace(/ /g, "\u00a0")).join(", ")}</p>}
              <div className="mt-3 sm:mt-4"><Price price={v.price_paise} mrp={v.mrp_paise} size="text-xl sm:text-2xl" /></div>
              {out ? <div className="mt-3 sm:mt-4"><NotifyMe productId={p.id} name={p.name} out /></div> : (
                <div className="mt-3 grid grid-cols-2 gap-1.5 max-[24rem]:[&_svg]:hidden sm:mt-4 sm:gap-2.5">
                  <button className="pill-gold min-h-11! gap-1.5! rounded-xl! px-2! py-2! sm:gap-2.5! sm:px-3!" onClick={() => { cartActions.add(v.id, 1); go("/checkout"); }} aria-busy={pending}><Zap aria-hidden size={16} />Buy<span className="sr-only"> {p.name} now</span></button>
                  <button className="pill-green min-h-11! gap-1.5! rounded-xl! px-2! py-2! sm:gap-2.5! sm:px-3!" onClick={() => { cartActions.add(v.id, 1); cartActions.open(true); }}><ShoppingBag aria-hidden size={16} className="text-gold" />Add<span className="sr-only"> {p.name} to cart</span></button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export const ProductGrid = ({ products, empty, ratings = {} }: { products: Product[]; empty: string; ratings?: Record<string, Rating> }) =>
  products.length ? <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:gap-7 xl:grid-cols-4">{products.map((p) => <li key={p.id}><ProductCard product={p} rating={ratings[p.id]} /></li>)}</ul> : <p className="card border-dashed py-20 text-center text-muted">{empty}</p>;
