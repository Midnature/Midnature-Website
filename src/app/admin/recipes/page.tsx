import { deleteRecipe, saveRecipe } from "../actions";
import { UploadField } from "@/components/admin/upload";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";

export const metadata = { title: "Recipes" };
type R = { id: string; slug: string; title: string; minutes: number; kind: string; summary: string; image_url: string | null; ingredients: string[]; steps: string[]; is_published: boolean; sort_order: number };
const form = (r?: R) => (
  <ActionForm action={saveRecipe} resetOnOk={!r}>{r && <input type="hidden" name="id" value={r.id} />}<div className="grid gap-4 sm:grid-cols-2"><Field label="Title"><input className="field" name="title" required defaultValue={r?.title} /></Field><Field label="Web address" hint="Made from the title if empty"><input className="field" name="slug" defaultValue={r?.slug} /></Field><Field label="Minutes"><input className="field" name="minutes" type="number" min={1} required defaultValue={r?.minutes} /></Field><Field label="Type" hint="Breakfast, drink, snack…"><input className="field" name="kind" required defaultValue={r?.kind} /></Field></div><Field label="Summary"><input className="field" name="summary" required defaultValue={r?.summary} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Ingredients, one per line"><textarea className="field" name="ingredients" rows={6} defaultValue={r?.ingredients.join("\n")} /></Field><Field label="Steps, one per line"><textarea className="field" name="steps" rows={6} defaultValue={r?.steps.join("\n")} /></Field></div><UploadField name="image_url" bucket="product-images" value={r?.image_url} label="Photo (a drawing is shown until you add one)" /><div className="flex items-end gap-6"><Field label="Position"><input className="field max-w-24" type="number" name="sort_order" defaultValue={r?.sort_order ?? 0} /></Field><label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="is_published" defaultChecked={r?.is_published} />Published</label></div><Submit>Save recipe</Submit></ActionForm>
);
export default async function Recipes() {
  const { supabase: db } = await requireAdmin();
  const list = must(await db.from("recipes").select("*").order("sort_order")) as R[];
  return <><PageHead title="Recipes" /><div className="grid items-start gap-6 xl:grid-cols-2"><Panel title="All recipes" flush>{list.length ? <ul className="divide-y divide-line">{list.map((r) => <li key={r.id}><details><summary className="flex justify-between px-4 py-3 hover:bg-gold-wash"><span>{r.title}</span>{!r.is_published && <Badge value="hidden" />}</summary><div className="border-t border-line bg-cream p-4">{form(r)}<ActionForm action={deleteRecipe} confirm={`Delete ${r.title}?`} className="mt-4"><input type="hidden" name="id" value={r.id} /><Submit className="link text-sm text-bad">Delete recipe</Submit></ActionForm></div></details></li>)}</ul> : <Empty>No recipes yet.</Empty>}</Panel><Panel title="Add a recipe">{form()}</Panel></div></>;
}
