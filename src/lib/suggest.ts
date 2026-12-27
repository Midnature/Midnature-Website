import "server-only";
import { publicClient } from "@/lib/supabase/public";
import type { Suggestion } from "@/lib/types";

type Row = {
  id: string; slug: string; name: string; status: string; is_featured: boolean;
  category: { slug: string; parent_id: string | null; id: string };
  images: { url: string; sort_order: number }[];
  variants: { id: string; label: string; price_paise: number; mrp_paise: number; available: number; sort_order: number }[];
};
const PLAIN = new Set(["honey", "raw", "pure", "reserve", "with", "and", "the", "combo", "monofloral"]);
const words = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !PLAIN.has(w));

/** What goes well with a cart, best first. Uses only what is on sale and in stock at this moment:
    a pair that includes a honey already chosen, then something from another shelf, then a honey not chosen yet. */
export function rank(products: Row[], inCart: string[]): Suggestion[] {
  const mine = products.filter((p) => p.variants.some((v) => inCart.includes(v.id)));
  const have = new Set(mine.flatMap((p) => words(p.name)));
  const shelves = new Set(mine.map((p) => p.category.parent_id ?? p.category.id));
  const pair = (p: Row) => p.category.slug === "combos";
  const hasPair = mine.some(pair);
  return products
    .flatMap((p, i) => {
      const v = p.variants.filter((x) => x.available > 0).sort((a, b) => a.sort_order - b.sort_order)[0];
      if (!v || p.status !== "active" || mine.includes(p)) return [];
      const shared = words(p.name).some((w) => have.has(w));
      const other = !shelves.has(p.category.parent_id ?? p.category.id);
      let score = pair(p) ? (hasPair ? 1 : shared ? 4 : 2) : other && !hasPair ? 5 : shared ? 0 : 3;
      if (p.is_featured) score += 0.4;
      if (v.mrp_paise > v.price_paise) score += 0.3;
      const s: Suggestion = {
        variant_id: v.id, name: p.name, slug: p.slug, label: v.label, price: v.price_paise, mrp: v.mrp_paise, pair: pair(p),
        image_url: [...p.images].sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? null,
      };
      return [{ s, score, i }];
    })
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 6)
    .map((x) => x.s);
}

/** Never stops the cart from loading: without an answer it simply suggests nothing. */
export async function suggest(inCart: string[]): Promise<Suggestion[]> {
  const { data, error } = await publicClient().from("products")
    .select("id, slug, name, status, is_featured, category:categories!inner(id, slug, parent_id), images:product_images(url, sort_order), variants:product_variants(id, label, price_paise, mrp_paise, available, sort_order)")
    .eq("club_only", false).or(`members_until.is.null,members_until.lte.${new Date().toISOString()}`).order("sort_order").order("name");
  if (error) { console.error("No suggestions", error.message); return []; }
  return rank(data as unknown as Row[], inCart);
}
