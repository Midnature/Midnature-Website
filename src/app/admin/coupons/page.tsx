import { deleteCoupon, saveWelcome } from "../actions";
import { CouponForm, type Coupon } from "@/components/admin/coupon-form";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, rupees } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Coupons" };
const state = (c: Coupon, now: string) => (!c.is_active ? "off" : c.ends_at && c.ends_at <= now ? "expired" : c.usage_limit && c.used_count >= c.usage_limit ? "used up" : c.starts_at && c.starts_at > now ? "scheduled" : "active");
export default async function Coupons() {
  const { supabase: db } = await requireAdmin();
  const [coupons, usage, products, categories, w, offer] = await Promise.all([db.from("coupons").select("*").order("created_at", { ascending: false }).then(must), db.rpc("admin_coupon_usage").then(must), db.from("products").select("id, name").is("archived_at", null).order("name").then(must), db.from("categories").select("id, name").order("name").then(must), db.from("store_settings").select("welcome_enabled, welcome_code").single().then(must), db.rpc("welcome_offer").then((r) => r.data)]);
  const fits = (coupons as Coupon[]).filter((c) => c.kind === "percent" && c.first_order_only && !c.members_only && c.applies_to === "all");
  const by = new Map((usage as { coupon_code: string; orders: number; discount_paise: number; sales_paise: number }[]).map((u) => [u.coupon_code, u]));
  const now = new Date().toISOString();
  return (
    <><PageHead title="Coupons" /><div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
      <Panel title="All coupons" flush>{coupons.length ? <ul className="divide-y divide-line">{(coupons as Coupon[]).map((c) => { const u = by.get(c.code), s = state(c, now); return (
        <li key={c.id}><details><summary className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 hover:bg-gold-wash"><span><strong>{c.code}</strong> <Badge value={s} /><span className="block text-sm text-muted">{c.kind === "percent" ? `${c.value}% off` : `${rupees(c.value)} off`}{c.min_order_paise > 0 && ` over ${rupees(c.min_order_paise)}`}{c.max_discount_paise && `, up to ${rupees(c.max_discount_paise)}`}{c.ends_at && `, until ${date(c.ends_at)}`}</span></span><span className="text-right text-sm tabular-nums">{u?.orders ?? 0}{c.usage_limit ? ` of ${c.usage_limit}` : ""} {u?.orders === 1 && !c.usage_limit ? "order" : "orders"}<span className="block text-muted">{rupees(u?.discount_paise ?? 0)} given, {rupees(u?.sales_paise ?? 0)} sold</span></span></summary>
          <div className="border-t border-line bg-cream p-4"><CouponForm c={c} products={products} categories={categories} /><ActionForm action={deleteCoupon} confirm={`Delete ${c.code}?`} className="mt-4"><input type="hidden" name="id" value={c.id} /><Submit className="link text-sm text-bad">Delete coupon</Submit></ActionForm></div></details></li>); })}</ul> : <Empty>No coupons yet.</Empty>}</Panel>
      <div className="space-y-6"><Panel title="Welcome popup" action={<Badge value={offer ? "active" : "off"}>{offer ? "Showing" : "Not showing"}</Badge>}>
        <p className="mb-4 text-sm text-muted">Offers new visitors a discount on their first order, a few seconds after the home page opens. It only ever shows while a working first-order coupon stands behind it.</p>
        {fits.length > 0 ? <ActionForm action={saveWelcome}><Field label="Coupon to offer"><select className="field" name="welcome_code" defaultValue={w.welcome_code ?? ""}><option value="">Choose</option>{fits.map((c) => <option key={c.id} value={c.code}>{c.code}, {c.value}% off</option>)}</select></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="welcome_enabled" defaultChecked={w.welcome_enabled} />Show the popup</label><Submit>Save</Submit></ActionForm>
          : <ActionForm action={saveWelcome}><Field label="Percent off the first order" hint="Makes a coupon such as WELCOME10: first order only, once per customer, on everything. You can change or stop it any time."><input className="field max-w-32" name="percent" inputMode="numeric" defaultValue="10" required /></Field><Submit name="do" value="create">Create coupon and show popup</Submit></ActionForm>}</Panel>
      <Panel title="Add a coupon"><CouponForm products={products} categories={categories} /></Panel></div></div></>
  );
}
