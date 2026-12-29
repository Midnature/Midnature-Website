import type { MetadataRoute } from "next";
import { getCategories, getProducts, getRecipes } from "@/lib/catalog";
import { absolute } from "@/lib/seo";
export const dynamic = "force-dynamic";
/** Pages worth finding. A date is given only where we know it. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, recipes] = await Promise.all([getProducts(), getCategories(), getRecipes()]);
  const latest = (list: typeof products) => list.map((p) => p.updated_at).sort().at(-1);
  const under = (id: string) => products.filter((p) => p.category.id === id || p.category.parent_id === id);
  return [
    ...["/", "/shop"].map((p) => ({ url: absolute(p), lastModified: latest(products) })),
    ...categories.map((c) => ({ url: absolute(`/collections/${c.slug}`), lastModified: latest(under(c.id)) })),
    ...products.map((p) => ({ url: absolute(`/products/${p.slug}`), lastModified: p.updated_at, images: p.images.map((i) => absolute(i.url)) })),
    ...["/honey-guide", "/harvest-club", "/our-story", "/lab-reports", "/recipes"].map((p) => ({ url: absolute(p) })),
    ...recipes.map((r) => ({ url: absolute(`/recipes/${r.slug}`) })),
    ...["/contact", "/track", "/shipping-returns", "/privacy", "/terms"].map((p) => ({ url: absolute(p) })),
  ];
}
