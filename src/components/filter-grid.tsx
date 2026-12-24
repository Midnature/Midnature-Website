"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useState, type ReactNode } from "react";
import { ProductCard } from "@/components/product-card";
import type { Product, Rating } from "@/lib/catalog";

/** Heading, filter buttons and the grid they filter. */
export function FilterGrid({ head, products, filters, ratings, empty }: { head: ReactNode; products: Product[]; filters: { id: string; name: string }[]; ratings: Record<string, Rating>; empty: string }) {
  const [on, setOn] = useState("");
  const useful = filters.filter((f) => products.some((p) => p.category.id === f.id || p.category.parent_id === f.id));
  const shown = on ? products.filter((p) => p.category.id === on || p.category.parent_id === on) : products;
  return (
    <MotionConfig reducedMotion="user">
      <div className="mb-6 flex sm:mb-10 flex-wrap items-end justify-between gap-6">
        {head}
        {useful.length > 1 && (
          <div role="group" aria-label="Filter products" className="flex flex-wrap gap-2.5">
            {[{ id: "", name: "All" }, ...useful].map((f) => <button key={f.id} aria-pressed={on === f.id} onClick={() => setOn(f.id)} className="min-h-10 rounded-full border border-line bg-white px-4 sm:px-5 text-sm font-semibold transition-colors hover:border-gold aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white">{f.name}</button>)}
          </div>
        )}
      </div>
      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:gap-7 xl:grid-cols-4">
          <AnimatePresence initial={false} mode="popLayout">{shown.map((p) => <motion.li key={p.id} layout exit={{ opacity: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}><ProductCard product={p} rating={ratings[p.id]} /></motion.li>)}</AnimatePresence>
        </ul>
      ) : <p className="card border-dashed py-20 text-center text-muted">{empty}</p>}
    </MotionConfig>
  );
}
