import type { Metadata } from "next";
import { Page, Title } from "@/components/page";
import { RecipeCard } from "@/components/recipe-card";
import { getRecipes } from "@/lib/catalog";

export const revalidate = 60;
export const metadata: Metadata = { title: "Honey recipes", description: "Simple daily recipes with raw honey and ghee.", alternates: { canonical: "/recipes" } };
export default async function Recipes() {
  const list = await getRecipes();
  return <Page><Title text="Easy ways to put a spoon of raw honey into an ordinary day.">Recipe journal</Title>{list.length ? <ul className="grid gap-6 sm:grid-cols-2 lg:gap-7 xl:grid-cols-4">{list.map((r) => <li key={r.id}><RecipeCard recipe={r} /></li>)}</ul> : <p className="text-muted">Recipes are on their way.</p>}</Page>;
}
