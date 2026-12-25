import Link from "@/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { removeProduct } from "../../actions";
import { ProductEditor } from "@/components/admin/product-editor";
import { ActionForm, Submit } from "@/components/form";
import { PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";

export const metadata = { title: "Product" };
export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase: db } = await requireAdmin();
  const isNew = id === "new";
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const [categories, business, p, alerts, items] = await Promise.all([
    db.from("categories").select("id, name, parent_id").order("sort_order").then(must), db.from("business_settings").select("gst_enabled, default_gst_rate, prices_include_gst").single().then(must),
    isNew ? null : db.from("products").select("*, product_images(*), product_variants(*, inventory(stock, low_stock_at)), contents:product_contents!product_contents_product_id_fkey(item_id, size_label, quantity, sort_order)").eq("id", id).maybeSingle().then((r) => r.data), isNew ? [] : db.from("product_alerts").select("email").eq("product_id", id).order("created_at").then(must),
    db.from("products").select("id, name").is("archived_at", null).order("name").then(must),
  ]);
  if (!isNew && !p) notFound();
  return (
    <>
      <PageHead title={isNew ? "Add product" : p.name} back={{ href: "/admin/products", label: "Products" }}>{p && !["draft"].includes(p.status) && !p.club_only && <Link className="btn-plain" href={`/products/${p.slug}`} target="_blank">View in shop</Link>}</PageHead>
      <ProductEditor key={p?.id ?? "new"} product={p} categories={categories} gst={business} items={items.filter((x) => x.id !== p?.id)} />
      {alerts.length > 0 && <Panel title={`${alerts.length} waiting to hear`} className="mt-6"><p className="mb-3 text-sm text-muted">Email these people when it&apos;s available. Put the addresses in BCC so they stay private.</p><textarea readOnly rows={3} className="field" value={alerts.map((a) => a.email).join(", ")} aria-label="Email addresses" /></Panel>}
      {p && <Panel title="Remove" className="mt-6"><ActionForm action={removeProduct} confirm={`Remove ${p.name}?`} className="flex flex-wrap items-center justify-between gap-3"><input type="hidden" name="id" value={p.id} /><p className="max-w-xl text-sm text-muted">If it has never been sold or stocked it&apos;s deleted for good. Otherwise it&apos;s archived, so past orders and reports stay correct.</p><Submit className="btn-danger">Remove product</Submit></ActionForm></Panel>}
    </>
  );
}
