import type { Metadata } from "next";
import { Crumbs, pageMeta } from "@/lib/seo";
import { Page, Title } from "@/components/page";
import { RecipeCard } from "@/components/recipe-card";
import { getRecipes } from "@/lib/catalog";

export const metadata: Metadata = pageMeta({ title: "Honey Recipes for Every Day", description: "Quick recipes with raw honey: haldi honey milk, iced mint tea, honey chilli paneer, dressings, pancakes and more, with ingredients and clear steps.", path: "/recipes" });
export default async function Recipes() {
  const list = await getRecipes();
  return <Page><Crumbs trail={[["Honey recipes", "/recipes"]]} /><Title text="Easy ways to put a spoon of raw honey into an ordinary day.">Recipe journal</Title>{list.length ? <><h2 className="sr-only">All recipes</h2><ul className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:gap-7 xl:grid-cols-4">{list.map((r) => <li key={r.id}><RecipeCard recipe={r} /></li>)}</ul></> : <p className="text-muted">Recipes are on their way.</p>}</Page>;
}
