import type { MetadataRoute } from "next";
import { getCategories, getProducts, getRecipes } from "@/lib/catalog";
import { siteUrl } from "@/lib/env";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, recipes] = await Promise.all([getProducts(), getCategories(), getRecipes()]);
  const u = siteUrl();
  return [
    ...["", "/shop", "/harvest-club", "/our-story", "/lab-reports", "/recipes", "/contact", "/track", "/shipping-returns", "/privacy", "/terms"].map((p) => ({ url: u + p })),
    ...categories.map((c) => ({ url: `${u}/collections/${c.slug}` })),
    ...products.map((p) => ({ url: `${u}/products/${p.slug}`, lastModified: p.updated_at })),
    ...recipes.map((r) => ({ url: `${u}/recipes/${r.slug}` })),
  ];
}
