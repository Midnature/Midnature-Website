import type { Metadata } from "next";
import { FilterGrid } from "@/components/filter-grid";
import { Page, Title } from "@/components/page";
import { getAllReviews, getCategories, getProducts } from "@/lib/catalog";

export const revalidate = 60;
export const metadata: Metadata = { title: "Shop honey, combos and ghee", description: "Every honey, combo and pantry staple from MIDNATURE.", alternates: { canonical: "/shop" } };

export default async function Shop() {
  const [products, categories, reviews] = await Promise.all([getProducts(), getCategories(), getAllReviews()]);
  return <Page><FilterGrid products={products} filters={categories.filter((c) => !c.parent_id)} ratings={reviews.ratings} empty="Products are on their way." head={<div className="-mb-4"><Title text="Every jar, pair and pantry staple in one place.">Shop the harvest</Title></div>} /></Page>;
}
