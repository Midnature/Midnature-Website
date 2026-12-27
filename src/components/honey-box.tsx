"use client";
import { ChevronDown, Minus, Plus } from "lucide-react";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { saveHoneyBox } from "@/app/(store)/actions";
import { ActionForm, Submit } from "@/components/form";
import { cartActions } from "@/lib/cart";
import { memberPrice } from "@/lib/club-price";
import { date, rupees } from "@/lib/format";

type Choice = { id: string; name: string; label: string; price_paise: number; mrp_paise: number; available: number; image: string | null };
type Item = { variant_id: string; quantity: number };
const HOW = [[1, "Every month"], [2, "Every 2 months"], [3, "Every 3 months"]] as const;

export function HoneyBox({ choices, percent, box, due, suggestion, manage }: { choices: Choice[]; percent: number; box: { items: Item[]; every_months: number; status: string; next_on: string } | null; due: boolean; suggestion: Item[]; manage: ReactNode }) {
  const start = (l: Item[]) => Object.fromEntries(l.filter((i) => choices.some((c) => c.id === i.variant_id)).map((i) => [i.variant_id, i.quantity]));
  const [n, setN] = useState<Record<string, number>>(start(box?.items ?? []));
  const items = Object.entries(n).filter(([, q]) => q > 0).map(([variant_id, quantity]) => ({ variant_id, quantity })), jars = items.reduce((t, i) => t + i.quantity, 0);
  const total = items.reduce((t, i) => { const c = choices.find((x) => x.id === i.variant_id)!; return t + memberPrice(c, percent) * i.quantity; }, 0);
  const names = [...new Set(choices.map((c) => c.name))], short = items.some((i) => (choices.find((c) => c.id === i.variant_id)?.available ?? 0) < i.quantity);
  const step = (id: string, by: number) => setN((v) => ({ ...v, [id]: Math.max(0, Math.min(6, (v[id] ?? 0) + by)) }));
  return (
    <div className="card p-5 sm:p-7">
      {box && <p className={`mb-5 rounded-xl p-3.5 text-sm ${due && box.status === "active" ? "bg-gold-wash font-semibold" : "bg-wash"}`}>{box.status === "paused" ? "Your box is paused. We won't remind you until you resume it." : due ? "It's time for your next box. Buy it whenever you like." : `We'll remind you about your next box on ${date(box.next_on)}.`}</p>}
      <ActionForm action={saveHoneyBox} className="space-y-5">
        <input type="hidden" name="items" value={JSON.stringify(items)} />
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="display text-xl">Choose your jars</h3>{suggestion.length > 0 && <button type="button" className="link text-sm" onClick={() => setN(start(suggestion))}>Use this month&apos;s selection</button>}</div>
        <ul className="divide-y divide-line border-y border-line">{names.map((name) => { const l = choices.filter((c) => c.name === name); return (
          <li key={name}><details open={name === names[0] || l.some((c) => box?.items.some((i) => i.variant_id === c.id))}><summary className="flex items-center gap-3 py-3.5">{l[0].image && <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-sand"><Image src={l[0].image} alt="" fill sizes="44px" className="object-cover" /></span>}<span className="flex-1 font-semibold">{name}</span>{l.some((c) => n[c.id]) && <span className="text-sm text-honey">{l.reduce((t, c) => t + (n[c.id] ?? 0), 0)} chosen</span>}<ChevronDown aria-hidden size={17} className="text-muted" /></summary>
            <ul className="grid gap-2 pb-4 sm:grid-cols-2">{l.map((c) => <li key={c.id} className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-sm ${n[c.id] ? "border-gold bg-gold-wash/50" : "border-line"}`}><span>{c.label}<span className="block text-muted">{rupees(memberPrice(c, percent))}{c.available <= 0 && ", out of stock"}</span></span>
              <span className="flex items-center"><button type="button" className="p-2 disabled:opacity-30" disabled={!n[c.id]} onClick={() => step(c.id, -1)} aria-label={`One fewer ${name}, ${c.label}`}><Minus aria-hidden size={15} /></button><span className="w-5 text-center font-semibold tabular-nums" aria-live="polite">{n[c.id] ?? 0}</span><button type="button" className="p-2 disabled:opacity-30" disabled={(n[c.id] ?? 0) >= 6 || jars >= 12} onClick={() => step(c.id, 1)} aria-label={`One more ${name}, ${c.label}`}><Plus aria-hidden size={15} /></button></span></li>)}</ul></details></li>); })}</ul>
        <fieldset><legend className="mb-2 font-semibold">How often?</legend><div className="flex flex-wrap gap-2">{HOW.map(([v, t]) => <label key={v} className="rounded-full border border-line px-4 py-2 text-sm font-semibold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-gold"><input type="radio" className="sr-only" name="every" value={v} defaultChecked={(box?.every_months ?? 1) === v} />{t}</label>)}</div></fieldset>
        <p className="flex justify-between border-t border-line pt-4"><span>{jars} {jars === 1 ? "jar" : "jars"} at member prices</span><strong className="font-serif text-xl tabular-nums">{rupees(total)}</strong></p>
        <div className="flex flex-wrap gap-3"><Submit className="pill-green">{box ? "Save changes" : "Save my box"}</Submit><button type="button" className="pill-gold" disabled={!items.length || short} onClick={() => { items.forEach((i) => cartActions.add(i.variant_id, i.quantity)); cartActions.open(true); }}>Buy this box now</button></div>
        {short && <p className="text-sm text-muted">Something in this box is out of stock, so it can&apos;t be bought yet. You can still save it.</p>}
      </ActionForm>
      {manage && <div className="mt-5 border-t border-line pt-4">{manage}</div>}
    </div>
  );
}
