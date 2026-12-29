import "server-only";
import { cache } from "react";
import type { Review } from "@/components/review-card";
import type { UgcVideo } from "@/components/ugc-videos";
import type { Offer } from "@/components/welcome-offer";
import { publicClient } from "@/lib/supabase/public";
import { serviceClient } from "@/lib/supabase/service";

export type Variant = { id: string; label: string; sku: string; price_paise: number; mrp_paise: number; available: number; weight_grams: number | null; sort_order: number };
export type Product = {
  id: string; slug: string; name: string; brand: string; short_description: string | null; description: string | null; ingredients: string | null; storage_info: string | null; shelf_life: string | null;
  badge: string | null; origin: string | null; status: "active" | "out_of_stock" | "coming_soon"; video_url: string | null; is_featured: boolean; sort_order: number; seo_title: string | null; seo_description: string | null; updated_at: string;
  category: { id: string; slug: string; name: string; parent_id: string | null };
  images: { url: string; alt: string; sort_order: number }[]; variants: Variant[];
  tagline: string | null; highlights: string[]; story_image_url: string | null; coming_sizes: string[]; contents: Inside[]; club_only: boolean; club_discount: boolean; members_until: string | null;
};
/** One honey inside a combo or basket. */
export type Inside = { quantity: number; size_label: string; sort_order: number; item: { slug: string; name: string; tagline: string | null; short_description: string | null } };
export type Category = { id: string; parent_id: string | null; slug: string; name: string; description: string | null; image_url: string | null };

const SELECT = `id, slug, name, brand, short_description, description, ingredients, storage_info, shelf_life, badge, origin, status, video_url, is_featured, sort_order, seo_title, seo_description, updated_at, tagline, highlights, story_image_url, coming_sizes, club_only, club_discount, members_until,
  contents:product_contents!product_contents_product_id_fkey(quantity, size_label, sort_order, item:products!product_contents_item_id_fkey(slug, name, tagline, short_description)),
  category:categories!inner(id, slug, name, parent_id), images:product_images(url, alt, sort_order), variants:product_variants(id, label, sku, price_paise, mrp_paise, available, weight_grams, sort_order)`;

const tidy = (p: Product) => {
  p.images.sort((a, b) => a.sort_order - b.sort_order);
  p.variants.sort((a, b) => a.sort_order - b.sort_order);
  p.contents = p.contents.filter((c) => c.item).sort((a, b) => a.sort_order - b.sort_order);
  if (p.status === "out_of_stock") p.variants.forEach((v) => (v.available = 0));
  return p;
};
/** Not in the shop itself: packs for members, and new honeys members see first. */
export const forMembers = (p: Product) => p.club_only || (!!p.members_until && Date.parse(p.members_until) > Date.now());
const sellable = (p: Product) => p.status === "coming_soon" || p.variants.length > 0;

function check<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(`Supabase: ${error.message}. Have the migrations in supabase/migrations been run?`);
  return data;
}

/* cache(): within one page, everyone who asks gets the answer to the first question. Nothing is shared between visits. */
const shelf = cache(async () => (check(await publicClient().from("products").select(SELECT).eq("club_only", false).order("sort_order").order("name")) as unknown as Product[]).map(tidy).filter(sellable));
export const getProducts = async () => (await shelf()).filter((p) => !forMembers(p));
export async function getClubProducts() {
  return (check(await publicClient().from("products").select(SELECT).or(`club_only.eq.true,members_until.gt.${new Date().toISOString()}`).neq("status", "coming_soon").order("sort_order").order("name")) as unknown as Product[]).map(tidy).filter(sellable);
}
type OneReview = { id: string; display_name: string; location: string | null; image_url: string | null; rating: number; body: string; created_at: string };
const REVIEW = "id, display_name, location, image_url, rating, body, created_at";
/** All a product page needs from the products: the one asked for, its reviews and the rest of the shelf, in one trip.
    Cloudflare sends six questions at a time; a seventh would wait for the first to come back. */
export const getProductPage = cache(async (slug: string): Promise<{ product: Product | null; reviews: OneReview[]; products: Product[] }> => {
  const rows = check(await publicClient().from("products").select(`${SELECT}, reviews(${REVIEW}, of:products!inner(slug))`).eq("club_only", false).eq("reviews.of.slug", slug)
    .order("sort_order").order("name").order("created_at", { referencedTable: "reviews", ascending: false }).limit(50, { referencedTable: "reviews" })) as unknown as (Product & { reviews?: OneReview[] })[];
  let reviews: OneReview[] = [];
  const all = rows.map(({ reviews: r, ...p }) => { if (p.slug === slug) reviews = r ?? []; return tidy(p as Product); }).filter(sellable);
  const products = all.filter((p) => !forMembers(p)), here = all.find((p) => p.slug === slug);
  if (here) return { product: here, reviews, products };
  // packs for members are not on the shelf
  const [p, theirs] = await Promise.all([
    publicClient().from("products").select(SELECT).eq("slug", slug).maybeSingle().then(check) as unknown as Promise<Product | null>,
    publicClient().from("reviews").select(`${REVIEW}, of:products!inner(slug)`).eq("of.slug", slug).order("created_at", { ascending: false }).limit(50).then(check) as unknown as Promise<OneReview[]>,
  ]);
  return { product: p && sellable(tidy(p)) ? p : null, reviews: theirs ?? [], products };
});
export const getProduct = async (slug: string) => (await getProductPage(slug)).product;
export const getCategories = cache(async () =>
  check(await publicClient().from("categories").select("id, parent_id, slug, name, description, image_url").order("sort_order").order("name")) as Category[]);

export const getStore = cache(async () => {
  const db = publicClient();
  const [settings, bar] = await Promise.all([
    db.from("store_settings").select("*").single(),
    db.from("announcements").select("id, label, message, code, link_url, link_label").order("sort_order").order("created_at"),
  ]);
  return { settings: check(settings), announcements: check(bar) ?? [] };
});
export type Recipe = { id: string; slug: string; title: string; minutes: number; kind: string; summary: string; image_url: string | null; ingredients: string[]; steps: string[] };
export const getRecipes = cache(async () => (check(await publicClient().from("recipes").select("id, slug, title, minutes, kind, summary, image_url, ingredients, steps").order("sort_order")) ?? []) as Recipe[]);

export type LabReport = { id: string; title: string; batch_number: string | null; lab_name: string | null; tested_on: string | null; results: { label: string; value: string }[]; file_url: string | null; product: { name: string; slug: string } | null };
export const getLabReports = async () =>
  (check(await publicClient().from("lab_reports").select("id, title, batch_number, lab_name, tested_on, results, file_url, product:products(name, slug)").order("tested_on", { ascending: false, nullsFirst: false })) ?? []) as unknown as LabReport[];

/** Videos switched on in the admin. */
export const getUgcVideos = async () => (check(await publicClient().from("ugc_videos").select("id, title, caption, video_url, poster_url, duration_seconds").eq("is_active", true).order("sort_order").order("created_at")) ?? []) as UgcVideo[];
/** The welcome offer, only while a working first-order coupon stands behind it. */
export const getWelcomeOffer = async () => check(await publicClient().rpc("welcome_offer")) as Offer | null;

export type Rating = { count: number; average: number };
/** Real averages from approved buyer reviews, by product. Products without reviews simply aren't in it. */
export async function getAllReviews() {
  const rows = check(await publicClient().from("reviews").select("id, product_id, display_name, location, image_url, rating, body, created_at, product:products(name)").order("created_at", { ascending: false }).limit(1000)) ?? [];
  const sums = new Map<string, { n: number; t: number }>();
  for (const r of rows) {
    const s = sums.get(r.product_id) ?? { n: 0, t: 0 };
    sums.set(r.product_id, { n: s.n + 1, t: s.t + r.rating });
  }
  return { latest: (rows as unknown as (Review & { product: { name: string } | null })[]).slice(0, 12).map((r) => ({ id: r.id, display_name: r.display_name, location: r.location, image_url: r.image_url, rating: r.rating, body: r.body, product: r.product?.name })) as Review[], ratings: Object.fromEntries([...sums].map(([k, v]) => [k, { count: v.n, average: v.t / v.n }])) as Record<string, Rating> };
}

/** The assistant's welcome, or null when chat is off. The rest of its settings stay on the server. */
export const getChatIntro = cache(async (): Promise<{ welcome: string; nudge: boolean } | null> => {
  if (!process.env.SUPABASE_SECRET_KEY) return null;
  const { data } = await serviceClient().from("chat_settings").select("chat_enabled, welcome, nudge_enabled").maybeSingle();
  return data?.chat_enabled ? { welcome: data.welcome, nudge: data.nudge_enabled } : null;
});
