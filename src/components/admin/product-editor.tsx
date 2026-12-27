"use client";
import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveProduct, type ProductInput } from "@/app/admin/actions";
import { Field } from "@/components/form";
import { Panel } from "@/components/ui";
import { upload, UploadField, uploadHint } from "@/components/admin/upload";
import { fromPaise, rupees, toPaise } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any -- the raw database row */
type V = { key: string; id: string | null; label: string; sku: string; mrp: string; price: string; kind: "none" | "percent" | "fixed"; off: string; weight: string; low: string; active: boolean; stock: string; was: number };
const blank = (): V => ({ key: crypto.randomUUID(), id: null, label: "", sku: "", mrp: "", price: "", kind: "none", off: "", weight: "", low: "5", active: true, stock: "0", was: 0 });

/** The same sum the database does, shown while typing. */
function final(v: V) {
  const mrp = toPaise(v.mrp), price = toPaise(v.price);
  if (!v.active && !v.mrp && !v.price) return { f: null, save: 0, pct: 0 }; // prepared, price to come
  if (!mrp || !price) return { error: "" };
  if (price > mrp) return { error: "The selling price can't be higher than the MRP" };
  const off = v.kind === "none" ? 0 : v.kind === "percent" ? (/^\d{1,2}$/.test(v.off) ? Math.round((price * Number(v.off)) / 100) : -1) : toPaise(v.off) ?? -1;
  if (off < 0 || (v.kind !== "none" && off === 0)) return { error: v.kind === "percent" ? "Enter a discount from 1 to 99%" : "Enter the discount amount" };
  if (off >= price) return { error: "The discount must leave a price above zero" };
  const f = price - off;
  return { f, save: mrp - f, pct: Math.floor(((mrp - f) * 100) / mrp) };
}

type Msg = { ok?: string; error?: string };
type Props = { product: any; items: { id: string; name: string }[]; categories: { id: string; name: string; parent_id: string | null }[]; gst: { gst_enabled: boolean; default_gst_rate: number | null; prices_include_gst: boolean } };

/** Starts afresh from the database after each save. The message lives out here so that it isn't lost when that happens. */
export function ProductEditor(props: Props) {
  const [msg, setMsg] = useState<Msg>({});
  return <Editor key={props.product?.updated_at ?? "new"} {...props} msg={msg} setMsg={setMsg} />;
}

function Editor({ product: p, categories, gst, items, msg, setMsg }: Props & { msg: Msg; setMsg: (m: Msg) => void }) {
  const router = useRouter();
  const [images, setImages] = useState<{ url: string; alt: string }[]>(() => [...(p?.product_images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order).map(({ url, alt }: any) => ({ url, alt })));
  const [video, setVideo] = useState<string | null>(p?.video_url ?? null);
  const [vs, setVs] = useState<V[]>(() => (p?.product_variants.length ? [...p.product_variants].sort((a: any, b: any) => a.sort_order - b.sort_order).map((v: any): V => ({ key: v.id, id: v.id, label: v.label, sku: v.sku, mrp: v.mrp_paise ? fromPaise(v.mrp_paise) : "", price: v.selling_price_paise ? fromPaise(v.selling_price_paise) : "", kind: v.discount_kind, off: v.discount_kind === "fixed" ? fromPaise(v.discount_value) : v.discount_value ? String(v.discount_value) : "", weight: v.weight_grams ? String(v.weight_grams) : "", low: String(v.inventory?.low_stock_at ?? 5), active: v.is_active, stock: String(v.inventory?.stock ?? 0), was: v.inventory?.stock ?? 0 })) : [{ ...blank(), key: "first" }]));
  const [inside, setInside] = useState<{ key: string; item_id: string; size_label: string; quantity: string }[]>(() => [...(p?.contents ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order).map((c: any) => ({ key: c.item_id, item_id: c.item_id, size_label: c.size_label, quantity: String(c.quantity) })));
  const put = (key: string, d: object) => setInside((l) => l.map((x) => (x.key === key ? { ...x, ...d } : x)));
  const [busy, setBusy] = useState<string | null>(null);
  const [reloading, reload] = useTransition();
  const change = (key: string, d: Partial<V>) => setVs((l) => l.map((v) => (v.key === key ? { ...v, ...d } : v)));
  const move = (i: number, d: number) => setImages((l) => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });

  async function add(files: File[], at?: number) {
    setBusy("upload"); setMsg({});
    try {
      for (const file of files.slice(0, at === undefined ? 5 - images.length : 1)) {
        const url = await upload("product-images", file);
        setImages((l) => (at === undefined ? [...l, { url, alt: "" }].slice(0, 5) : l.map((x, i) => (i === at ? { ...x, url } : x))));
      }
      if (at === undefined && files.length > 5 - images.length) setMsg({ error: "A product can have up to 5 images. The rest were skipped." });
    } catch (e) { setMsg({ error: (e as Error).message }); }
    setBusy(null);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = (k: string) => String(f.get(k) ?? "");
    const soon = t("status") === "coming_soon";
    const used = vs.filter((v) => !(v.id === null && !v.label && !v.sku && !v.mrp && !v.price && (soon || t("status") === "draft")));
    for (const v of used) { const r = final(v); if (r.f === undefined) return setMsg({ error: `${v.label || "A size"}: ${r.error || "enter the MRP and selling price"}` }); }
    setBusy("save"); setMsg({});
    const input: ProductInput = {
      id: p?.id ?? null, name: t("name"), slug: t("slug"), category_id: t("category_id"), brand: t("brand"), short_description: t("short_description"), description: t("description"), ingredients: t("ingredients"), storage_info: t("storage_info"), shelf_life: t("shelf_life"), badge: t("badge"), origin: t("origin"), club_only: f.has("club_only"),
      status: t("status") as ProductInput["status"], is_featured: f.has("is_featured"), sort_order: Number(t("sort_order")) || 0, hsn_code: t("hsn_code"), gst_rate: t("gst_rate") === "" ? null : Number(t("gst_rate")), seo_title: t("seo_title"), seo_description: t("seo_description"), video_url: video, images,
      tagline: t("tagline"), highlights: t("highlights").split("\n").map((x) => x.trim()).filter(Boolean), story_image_url: t("story_image_url") || null, contents: inside.map((x) => ({ item_id: x.item_id, size_label: x.size_label, quantity: Number(x.quantity) || 1 })),
      variants: used.map((v) => ({ id: v.id, label: v.label, sku: v.sku, mrp_paise: toPaise(v.mrp), selling_price_paise: toPaise(v.price), discount_kind: v.kind, discount_value: v.kind === "none" ? 0 : v.kind === "percent" ? Number(v.off) : toPaise(v.off)!, weight_grams: Number(v.weight) || null, low_stock_at: Number(v.low) || 0, stock_change: v.stock === "" ? 0 : Number(v.stock) - v.was, is_active: v.active })),
    };
    const r = await saveProduct(input).catch(() => ({ error: "We lost the connection. Try again." } as { id?: string; error?: string }));
    setBusy(null);
    if (r.error) return setMsg({ error: r.error });
    if (!p) router.push(`/admin/products/${r.id}`); else { setMsg({ ok: "Saved" }); reload(() => router.refresh()); }
  }

  const tree = categories.filter((c) => !c.parent_id).flatMap((c) => [c, ...categories.filter((x) => x.parent_id === c.id)]);
  return (
    <form onSubmit={submit}><fieldset disabled={busy === "save" || reloading} className="min-w-0 space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel title="Product"><div className="space-y-4">
            <Field label="Name"><input className="field" name="name" required defaultValue={p?.name} maxLength={140} /></Field>
            <Field label="Story title (optional)" hint="A name such as Mangrove Gold, shown above the product's name"><input className="field" name="tagline" defaultValue={p?.tagline ?? ""} maxLength={40} /></Field>
            <Field label="Short description" hint="One line, shown on product cards"><input className="field" name="short_description" defaultValue={p?.short_description ?? ""} maxLength={240} /></Field>
            <Field label="Description"><textarea className="field" name="description" rows={6} defaultValue={p?.description ?? ""} /></Field>
            <Field label="Highlights (optional)" hint="One on each line, up to 6. Only say what you can show is true."><textarea className="field" name="highlights" rows={3} defaultValue={(p?.highlights ?? []).join("\n")} /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Ingredients"><textarea className="field" name="ingredients" rows={2} defaultValue={p?.ingredients ?? ""} /></Field><Field label="Storage"><textarea className="field" name="storage_info" rows={2} defaultValue={p?.storage_info ?? ""} /></Field></div>
            <Field label="Shelf life" hint="For example, best before 18 months from packing"><input className="field" name="shelf_life" maxLength={300} defaultValue={p?.shelf_life ?? ""} /></Field>
          </div></Panel>
          <Panel title={`Images (${images.length} of 5)`}>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {images.map((im, i) => (
                <li key={im.url} className="space-y-1.5"><div className={`relative aspect-[6/5] overflow-hidden rounded-lg bg-sand ${i === 0 ? "outline-2 outline-gold" : ""}`}><Image src={im.url} alt="" fill sizes="180px" className="object-cover" />{i === 0 && <span className="absolute top-1 left-1 rounded bg-brand px-1.5 text-xs text-gold-light">Main</span>}</div>
                  <input className="field py-1! text-base! sm:text-xs!" placeholder="Describe the image" aria-label={`Description of image ${i + 1}`} value={im.alt} onChange={(e) => setImages((l) => l.map((x, n) => (n === i ? { ...x, alt: e.target.value } : x)))} />
                  <div className="flex items-center justify-between text-xs"><button type="button" disabled={i === 0} className="p-1.5 disabled:opacity-25" onClick={() => move(i, -1)} aria-label={`Move image ${i + 1} earlier`}><ArrowLeft aria-hidden size={15} /></button><label className="link has-focus-visible:outline-2">Replace<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => { const fl = [...(e.target.files ?? [])]; e.target.value = ""; if (fl.length) add(fl, i); }} /></label><button type="button" className="p-1.5 text-bad" onClick={() => setImages((l) => l.filter((_, n) => n !== i))} aria-label={`Delete image ${i + 1}`}><Trash2 aria-hidden size={15} /></button><button type="button" disabled={i === images.length - 1} className="p-1.5 disabled:opacity-25" onClick={() => move(i, 1)} aria-label={`Move image ${i + 1} later`}><ArrowRight aria-hidden size={15} /></button></div>
                  {i > 0 && <button type="button" className="link text-xs" onClick={() => setImages((l) => [l[i], ...l.filter((_, n) => n !== i)])}>Make main image</button>}</li>
              ))}
              {images.length < 5 && <li><label className="grid aspect-[6/5] place-items-center rounded-lg border-2 border-dashed border-gold/60 text-center text-sm hover:bg-gold-wash has-focus-visible:outline-2">{busy === "upload" ? "Uploading…" : <span><Plus aria-hidden className="mx-auto" />Add images</span>}<input type="file" multiple className="sr-only" disabled={!!busy} accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => { const fl = [...(e.target.files ?? [])]; e.target.value = ""; if (fl.length) add(fl); }} /></label></li>}
            </ul><p className="mt-3 text-xs text-muted">{uploadHint("product-images")}. Landscape photos around 1200 × 1000 fit the cards best.</p>
            <div className="mt-6 border-t border-line pt-4"><p className="mb-2 text-sm font-medium">Video (one, optional)</p>{video && <video src={video} controls className="mb-3 max-h-64 rounded-lg" />}<div className="flex items-center gap-4"><label className="btn-plain has-focus-visible:outline-2">{busy === "video" ? "Uploading…" : video ? "Replace video" : "Add video"}<input type="file" className="sr-only" accept="video/mp4,video/webm" disabled={!!busy} onChange={async (e) => { const fl = e.target.files?.[0]; e.target.value = ""; if (!fl) return; setBusy("video"); setMsg({}); try { setVideo(await upload("product-videos", fl)); } catch (x) { setMsg({ error: (x as Error).message }); } setBusy(null); }} /></label>{video && <button type="button" className="link text-sm text-bad" onClick={() => setVideo(null)}>Delete video</button>}<span className="text-xs text-muted">{uploadHint("product-videos")}</span></div></div>
          </Panel>
          <Panel title="What's inside (for combos and baskets)">
            <ul className="space-y-3">{inside.map((x) => <li key={x.key} className="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[2fr_1fr_5rem_auto]"><Field label="Product" className="max-sm:col-span-2"><select className="field" value={x.item_id} onChange={(e) => put(x.key, { item_id: e.target.value })}><option value="">Choose</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field><Field label="Size"><input className="field" value={x.size_label} placeholder="250 g" maxLength={40} onChange={(e) => put(x.key, { size_label: e.target.value })} /></Field><Field label="How many"><input className="field" inputMode="numeric" value={x.quantity} onChange={(e) => put(x.key, { quantity: e.target.value.replace(/\D/g, "") })} /></Field><button type="button" className="link min-h-10 text-sm text-bad" onClick={() => setInside((l) => l.filter((y) => y.key !== x.key))}>Remove</button></li>)}</ul>
            <button type="button" className="btn-plain mt-3" onClick={() => setInside((l) => [...l, { key: crypto.randomUUID(), item_id: "", size_label: "", quantity: "1" }])}><Plus aria-hidden size={16} />Add an item</button><p className="mt-3 text-xs text-muted">Links this pack and its honeys to each other in the shop. The pack keeps its own stock: selling one doesn&apos;t take jars off the single honeys.</p>
          </Panel>
          <Panel title="Sizes, prices and stock">
            <ul className="space-y-5">{vs.map((v) => { const r = final(v); return (
              <li key={v.key} className="rounded-lg border border-line p-4">
                <div className="grid gap-3 sm:grid-cols-4"><Field label="Size or pack"><input className="field" value={v.label} placeholder="500 g" onChange={(e) => change(v.key, { label: e.target.value })} /></Field><Field label="SKU"><input className="field uppercase" value={v.sku} onChange={(e) => change(v.key, { sku: e.target.value.toUpperCase() })} /></Field><Field label="Weight (grams)"><input className="field" inputMode="numeric" value={v.weight} onChange={(e) => change(v.key, { weight: e.target.value.replace(/\D/g, "") })} /></Field><Field label="Low-stock alert at"><input className="field" inputMode="numeric" value={v.low} onChange={(e) => change(v.key, { low: e.target.value.replace(/\D/g, "") })} /></Field>
                  <Field label="MRP (₹)"><input className="field" inputMode="decimal" value={v.mrp} onChange={(e) => change(v.key, { mrp: e.target.value })} /></Field><Field label="Selling price (₹)"><input className="field" inputMode="decimal" value={v.price} onChange={(e) => change(v.key, { price: e.target.value })} /></Field><Field label="Extra discount"><select className="field" value={v.kind} onChange={(e) => change(v.key, { kind: e.target.value as V["kind"], off: "" })}><option value="none">None</option><option value="percent">Percentage</option><option value="fixed">Amount (₹)</option></select></Field><Field label="In stock"><input className="field" inputMode="numeric" value={v.stock} onChange={(e) => change(v.key, { stock: e.target.value.replace(/\D/g, "").slice(0, 6) })} /></Field>{v.kind !== "none" && <Field label={v.kind === "percent" ? "Percent off" : "₹ off"}><input className="field" inputMode="decimal" value={v.off} onChange={(e) => change(v.key, { off: e.target.value })} /></Field>}</div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm">{r.f === null ? <p className="text-muted">Shown as “coming soon”. Add both prices and tick On sale when you&apos;re ready.</p> : r.f !== undefined ? <p>Customer pays <strong className="text-lg">{rupees(r.f)}</strong>{r.save > 0 && <> <s className="text-muted">{v.mrp && rupees(toPaise(v.mrp))}</s> <span className="font-medium text-good">{r.pct}% off, saves {rupees(r.save)}</span></>}</p> : <p className={r.error ? "text-bad" : "text-muted"}>{r.error || "Enter the MRP and selling price"}</p>}
                  <div className="flex items-center gap-4">{v.id && <Link className="link" href={`/admin/inventory?v=${v.id}#history`}>Stock history</Link>}<label className="flex items-center gap-2"><input type="checkbox" checked={v.active} onChange={(e) => change(v.key, { active: e.target.checked })} />On sale</label><button type="button" className="link text-bad" onClick={() => setVs((l) => l.filter((x) => x.key !== v.key))}>Remove</button></div></div>
              </li>); })}</ul>
            <button type="button" className="btn-plain mt-4" onClick={() => setVs((l) => [...l, blank()])}><Plus aria-hidden size={16} />Add a size</button><p className="mt-3 text-xs text-muted">Changing “In stock” here is recorded in the stock history as a corrected count. When a new batch arrives, use the Inventory page instead, so its cost is counted in your profit.</p>
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Visibility"><div className="space-y-4"><Field label="Status"><select className="field" name="status" defaultValue={p?.status ?? "draft"}><option value="draft">Draft, hidden from the shop</option><option value="active">Active, on sale</option><option value="out_of_stock">Out of stock, shown but not sold</option><option value="coming_soon">Coming soon, with Notify me</option></select></Field>
            <Field label="Category"><select className="field" name="category_id" required defaultValue={p?.category_id ?? ""}><option value="">Choose</option>{tree.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? "— " : ""}{c.name}</option>)}</select></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_featured" defaultChecked={p?.is_featured} />Featured</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="club_only" defaultChecked={p?.club_only} />Only Harvest Club members can buy it</label>
            <Field label="Position" hint="Lower numbers come first"><input className="field" name="sort_order" type="number" defaultValue={p?.sort_order ?? 0} /></Field></div></Panel>
          <Panel title="Details"><div className="space-y-4"><Field label="Brand"><input className="field" name="brand" defaultValue={p?.brand ?? "MIDNATURE"} /></Field><Field label="Place of origin" hint="For example, Kashmir Valley"><input className="field" name="origin" maxLength={60} defaultValue={p?.origin ?? ""} /></Field><UploadField bucket="product-images" name="story_image_url" label="Story picture (optional)" value={p?.story_image_url ?? null} /><Field label="Label on the photo" hint="For example, Bestseller. Only say it if it's true."><input className="field" name="badge" maxLength={24} defaultValue={p?.badge ?? ""} /></Field></div></Panel>
          {gst.gst_enabled ? <Panel title="GST"><div className="space-y-4"><Field label="GST rate (%)" hint={`Leave empty for the store rate, ${gst.default_gst_rate}%. Prices ${gst.prices_include_gst ? "include" : "don't include"} GST.`}><input className="field" name="gst_rate" type="number" min={0} max={100} step="0.01" defaultValue={p?.gst_rate ?? ""} /></Field><Field label="HSN code"><input className="field" name="hsn_code" inputMode="numeric" defaultValue={p?.hsn_code ?? ""} /></Field></div></Panel> : <><input type="hidden" name="gst_rate" value={p?.gst_rate ?? ""} /><input type="hidden" name="hsn_code" value={p?.hsn_code ?? ""} /></>}
          <Panel title="Search engines"><div className="space-y-4"><Field label="Web address" hint="Made from the name if empty"><input className="field" name="slug" defaultValue={p?.slug ?? ""} /></Field><Field label="Title"><input className="field" name="seo_title" maxLength={120} defaultValue={p?.seo_title ?? ""} /></Field><Field label="Description"><textarea className="field" name="seo_description" rows={3} maxLength={320} defaultValue={p?.seo_description ?? ""} /></Field></div></Panel>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-4 border-t border-gold bg-cream px-4 py-3 sm:-mx-8 sm:px-8"><button className="btn-main" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save product"}</button>{(msg.error || msg.ok) && <p role={msg.error ? "alert" : "status"} className={`text-sm ${msg.error ? "text-bad" : "text-good"}`}>{msg.error ?? msg.ok}</p>}</div>
    </fieldset></form>
  );
}
