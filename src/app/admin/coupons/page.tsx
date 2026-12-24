import { deleteCoupon } from "../actions";
import { CouponForm, type Coupon } from "@/components/admin/coupon-form";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, rupees } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Coupons" };
const state = (c: Coupon, now: string) => (!c.is_active ? "off" : c.ends_at && c.ends_at <= now ? "expired" : c.usage_limit && c.used_count >= c.usage_limit ? "used up" : c.starts_at && c.starts_at > now ? "scheduled" : "active");
export default async function Coupons() {
  const { supabase: db } = await requireAdmin();
  const [coupons, usage, products, categories] = await Promise.all([db.from("coupons").select("*").order("created_at", { ascending: false }).then(must), db.rpc("admin_coupon_usage").then(must), db.from("products").select("id, name").is("archived_at", null).order("name").then(must), db.from("categories").select("id, name").order("name").then(must)]);
  const by = new Map((usage as { coupon_code: string; orders: number; discount_paise: number; sales_paise: number }[]).map((u) => [u.coupon_code, u]));
  const now = new Date().toISOString();
  return (
    <><PageHead title="Coupons" /><div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
      <Panel title="All coupons" flush>{coupons.length ? <ul className="divide-y divide-line">{(coupons as Coupon[]).map((c) => { const u = by.get(c.code), s = state(c, now); return (
        <li key={c.id}><details><summary className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 hover:bg-gold-wash"><span><strong>{c.code}</strong> <Badge value={s} /><span className="block text-sm text-muted">{c.kind === "percent" ? `${c.value}% off` : `${rupees(c.value)} off`}{c.min_order_paise > 0 && ` over ${rupees(c.min_order_paise)}`}{c.max_discount_paise && `, up to ${rupees(c.max_discount_paise)}`}{c.ends_at && `, until ${date(c.ends_at)}`}</span></span><span className="text-right text-sm tabular-nums">{u?.orders ?? 0}{c.usage_limit ? ` of ${c.usage_limit}` : ""} {u?.orders === 1 && !c.usage_limit ? "order" : "orders"}<span className="block text-muted">{rupees(u?.discount_paise ?? 0)} given, {rupees(u?.sales_paise ?? 0)} sold</span></span></summary>
          <div className="border-t border-line bg-cream p-4"><CouponForm c={c} products={products} categories={categories} /><ActionForm action={deleteCoupon} confirm={`Delete ${c.code}?`} className="mt-4"><input type="hidden" name="id" value={c.id} /><Submit className="link text-sm text-bad">Delete coupon</Submit></ActionForm></div></details></li>); })}</ul> : <Empty>No coupons yet.</Empty>}</Panel>
      <Panel title="Add a coupon"><CouponForm products={products} categories={categories} /></Panel></div></>
  );
}
