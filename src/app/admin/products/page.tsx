import Image from "next/image";
import { Pencil } from "lucide-react";
import Link from "@/components/link";
import { archiveProduct, duplicateProduct } from "../actions";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { rupees } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Products" };
type P = { id: string; name: string; status: string; club_only: boolean; archived_at: string | null; category: { name: string }; product_images: { url: string; sort_order: number }[]; product_variants: { label: string; price_paise: number; mrp_paise: number; available: number; is_active: boolean }[]; product_alerts: { count: number }[] };
export default async function Products({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const s = await searchParams;
  const { supabase: db } = await requireAdmin();
  let q = db.from("products").select("id, name, status, club_only, archived_at, category:categories(name), product_images(url, sort_order), product_variants(label, price_paise, mrp_paise, available, is_active), product_alerts(count)").order("sort_order").order("name").order("sort_order", { referencedTable: "product_variants" });
  q = s.show === "archived" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (s.show && s.show !== "archived") q = q.eq("status", s.show);
  if (s.q) q = q.ilike("name", `%${s.q.replace(/[%_\\]/g, "\\$&")}%`);
  const rows = must(await q) as unknown as P[];
  return (
    <>
      <PageHead title="Products"><Link href="/admin/products/new" className="btn-main">Add product</Link></PageHead>
      <form className="mb-4 flex flex-wrap gap-2"><input className="field max-w-xs" name="q" defaultValue={s.q} placeholder="Search by name" aria-label="Search products" /><select className="field w-auto!" name="show" defaultValue={s.show} aria-label="Show"><option value="">All current</option><option value="active">Active</option><option value="draft">Draft</option><option value="out_of_stock">Out of stock</option><option value="coming_soon">Coming soon</option><option value="archived">Archived</option></select><button className="btn-plain">Show</button></form>
      <div className="panel overflow-x-auto">{rows.length ? <table className="table-x"><thead><tr><th>Product</th><th>Status</th><th>Sizes and prices</th><th className="num">Available</th><th /></tr></thead><tbody>{rows.map((p) => { const img = p.product_images.sort((a, b) => a.sort_order - b.sort_order)[0]; const vs = p.product_variants.filter((v) => v.is_active); return (
        <tr key={p.id}><td><div className="flex gap-3"><span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-sand">{img && <Image src={img.url} alt="" fill sizes="48px" className="object-cover" />}</span><span><Link className="link font-medium" href={`/admin/products/${p.id}`}>{p.name}</Link><span className="block text-muted">{p.category.name}{p.club_only && ", club only"}</span><Link className="btn-main mt-2 xl:hidden" href={`/admin/products/${p.id}`} aria-label={`Edit ${p.name}`}><Pencil aria-hidden size={15} />Edit</Link></span></div></td>
          <td>{p.archived_at ? <Badge value="archived" /> : <Badge value={p.status} />}{p.product_alerts[0]?.count > 0 && <span className="mt-1 block text-xs text-muted">{p.product_alerts[0].count} waiting to hear</span>}</td>
          <td>{vs.map((v) => <span key={v.label} className="block">{v.label}: {rupees(v.price_paise)}{v.mrp_paise > v.price_paise && <s className="ml-1 text-muted">{rupees(v.mrp_paise)}</s>}</span>)}</td><td className="num">{vs.map((v) => <span key={v.label} className={`block ${v.available <= 0 ? "text-bad" : ""}`}>{v.available}</span>)}</td>
          <td className="text-right"><div className="flex items-center justify-end gap-3"><Link className="btn-main max-xl:hidden" href={`/admin/products/${p.id}`} aria-label={`Edit ${p.name}`}><Pencil aria-hidden size={15} />Edit</Link><form action={duplicateProduct}><input type="hidden" name="id" value={p.id} /><button className="link">Duplicate</button></form><ActionForm action={archiveProduct} className=""><input type="hidden" name="id" value={p.id} /><Submit className="link" name="do" value={p.archived_at ? "restore" : "archive"}>{p.archived_at ? "Restore" : "Archive"}</Submit></ActionForm></div></td></tr>); })}</tbody></table> : <Empty>No products here. <Link className="link" href="/admin/products/new">Add one</Link></Empty>}</div>
    </>
  );
}
