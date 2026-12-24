"use client";
import { useState } from "react";
import { saveCoupon } from "@/app/admin/actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { fromPaise } from "@/lib/format";
import { localValue } from "@/lib/local-time";

export type Coupon = { id: string; code: string; description: string | null; kind: string; value: number; min_order_paise: number; max_discount_paise: number | null; starts_at: string | null; ends_at: string | null; usage_limit: number | null; per_customer_limit: number | null; used_count: number; first_order_only: boolean; members_only: boolean; share_in_chat: boolean; applies_to: string; product_ids: string[]; category_ids: string[]; is_active: boolean };
type Opt = { id: string; name: string };
export function CouponForm({ c, products, categories }: { c?: Coupon; products: Opt[]; categories: Opt[] }) {
  const [kind, setKind] = useState(c?.kind ?? "percent");
  const [scope, setScope] = useState(c?.applies_to ?? "all");
  const list = scope === "products" ? products : categories, picked = scope === "products" ? c?.product_ids : c?.category_ids;
  return (
    <ActionForm action={saveCoupon} resetOnOk={!c}>{c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Code"><input className="field uppercase" name="code" required maxLength={24} placeholder="WELCOME10" defaultValue={c?.code} /></Field><Field label="Discount"><select className="field" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></Field><Field label={kind === "percent" ? "Percent off" : "Amount off (₹)"}><input key={kind} className="field" name="value" inputMode="decimal" required defaultValue={c && c.kind === kind ? (kind === "percent" ? c.value : fromPaise(c.value)) : ""} /></Field>
        <Field label="Minimum cart value (₹)"><input className="field" name="min_order" inputMode="decimal" defaultValue={c?.min_order_paise ? fromPaise(c.min_order_paise) : ""} /></Field><Field label="Maximum discount (₹)"><input className="field" name="max_discount" inputMode="decimal" defaultValue={fromPaise(c?.max_discount_paise)} /></Field><Field label="Total uses allowed"><input className="field" name="usage_limit" type="number" min={1} defaultValue={c?.usage_limit ?? ""} /></Field>
        <Field label="Starts"><input className="field" name="starts_at" type="datetime-local" defaultValue={localValue(c?.starts_at)} /></Field><Field label="Expires"><input className="field" name="ends_at" type="datetime-local" defaultValue={localValue(c?.ends_at)} /></Field><Field label="Uses per customer"><input className="field" name="per_customer_limit" type="number" min={1} defaultValue={c?.per_customer_limit ?? ""} /></Field></div>
      <Field label="Works on"><select className="field" name="applies_to" value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">The whole store</option><option value="products">Selected products</option><option value="categories">Selected categories</option></select></Field>
      {scope !== "all" && <fieldset className="max-h-52 space-y-2 overflow-y-auto rounded-md border border-line p-3 text-sm"><legend className="sr-only">Choose</legend>{list.map((x) => <label key={x.id} className="flex items-center gap-2"><input type="checkbox" name={scope === "products" ? "product_ids" : "category_ids"} value={x.id} defaultChecked={picked?.includes(x.id)} />{x.name}</label>)}</fieldset>}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="first_order_only" defaultChecked={c?.first_order_only} />First order only</label><label className="flex items-center gap-2"><input type="checkbox" name="members_only" defaultChecked={c?.members_only} />Harvest Club members only</label><label className="flex items-center gap-2"><input type="checkbox" name="share_in_chat" defaultChecked={c?.share_in_chat} />The assistant may offer it</label><label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} />Active</label></div>
      <Field label="Private note (optional)"><input className="field" name="description" defaultValue={c?.description ?? ""} /></Field><p className="text-xs text-muted">Empty boxes mean no limit. Times are in India time.</p><Submit>Save coupon</Submit></ActionForm>
  );
}
