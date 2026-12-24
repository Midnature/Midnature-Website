import { deleteCategory, saveCategory } from "../actions";
import { UploadField } from "@/components/admin/upload";
import { ActionForm, Field, Submit } from "@/components/form";
import { PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";

export const metadata = { title: "Categories" };
type C = { id: string; parent_id: string | null; name: string; slug: string; description: string | null; image_url: string | null; sort_order: number; is_active: boolean; products: { count: number }[] };
export default async function Categories() {
  const { supabase: db } = await requireAdmin();
  const all = must(await db.from("categories").select("*, products(count)").order("sort_order").order("name")) as C[];
  const top = all.filter((c) => !c.parent_id);
  const form = (c?: C) => (
    <ActionForm action={saveCategory} resetOnOk={!c}>{c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input className="field" name="name" required defaultValue={c?.name} /></Field><Field label="Inside"><select className="field" name="parent_id" defaultValue={c?.parent_id ?? ""}><option value="">Top level</option>{top.filter((x) => x.id !== c?.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Web address" hint="Made from the name if empty"><input className="field" name="slug" defaultValue={c?.slug} /></Field><Field label="Position"><input className="field" name="sort_order" type="number" defaultValue={c?.sort_order ?? 0} /></Field></div>
      <Field label="Description"><textarea className="field" name="description" rows={2} defaultValue={c?.description ?? ""} /></Field><UploadField name="image_url" bucket="product-images" value={c?.image_url} label="Round image on the homepage" /><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} />Show in the shop</label><Submit>Save category</Submit></ActionForm>
  );
  return (
    <><PageHead title="Categories" /><div className="grid items-start gap-6 xl:grid-cols-2">
      <Panel title="All categories" flush><ul className="divide-y divide-line">{top.flatMap((c) => [c, ...all.filter((x) => x.parent_id === c.id)]).map((c) => <li key={c.id}><details><summary className={`flex justify-between px-4 py-3 hover:bg-gold-wash ${c.parent_id ? "pl-10" : "font-medium"}`}><span>{c.name}{!c.is_active && <span className="text-muted"> (hidden)</span>}</span><span className="text-sm font-normal text-muted">{c.products[0]?.count ?? 0} products</span></summary><div className="border-t border-line bg-cream p-4">{form(c)}<ActionForm action={deleteCategory} confirm={`Delete ${c.name}?`} className="mt-3 space-y-2"><input type="hidden" name="id" value={c.id} /><Submit className="link text-sm text-bad">Delete category</Submit></ActionForm></div></details></li>)}</ul></Panel>
      <Panel title="Add a category">{form()}</Panel></div></>
  );
}
