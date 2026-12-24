import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotifyMe } from "@/components/small-forms";
import { Page } from "@/components/page";
import { ProductCard, Stars } from "@/components/product-card";
import { ProductBuy, ProductGallery } from "@/components/product-detail";
import { getProduct, getProducts, getReviews } from "@/lib/catalog";
import { siteUrl } from "@/lib/env";
import { date } from "@/lib/format";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };
export const generateStaticParams = async () => (await getProducts()).map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  const title = p.seo_title || p.name;
  const description = p.seo_description || p.short_description || p.description?.slice(0, 155) || `${p.name} from MIDNATURE.`;
  return { title, description, alternates: { canonical: `/products/${p.slug}` }, openGraph: { title, description, images: p.images.slice(0, 1).map((i) => i.url) } };
}

export default async function ProductPage({ params }: Props) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const reviews = await getReviews(p.id);
  const abs = (u: string) => (u.startsWith("/") ? siteUrl() + u : u);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.short_description ?? p.description ?? undefined, image: p.images.map((i) => abs(i.url)), brand: { "@type": "Brand", name: p.brand },
    ...(p.variants.length && p.status !== "coming_soon" && { offers: p.variants.map((v) => ({ "@type": "Offer", name: v.label, sku: v.sku, price: (v.price_paise / 100).toFixed(2), priceCurrency: "INR", url: `${siteUrl()}/products/${p.slug}`, availability: `https://schema.org/${v.available > 0 ? "InStock" : "OutOfStock"}` })) }),
    ...(reviews.length && { aggregateRating: { "@type": "AggregateRating", ratingValue: (reviews.reduce((n, r) => n + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length } }),
  };
  const facts = [["Ingredients", p.ingredients], ["Storage", p.storage_info], ["Shelf life", p.shelf_life], ["Brand", p.brand]].filter(([, v]) => v);
  const rating = reviews.length ? { count: reviews.length, average: reviews.reduce((n, r) => n + r.rating, 0) / reviews.length } : null;
  const more = (await getProducts()).filter((x) => x.id !== p.id && x.status !== "coming_soon").slice(0, 4);
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="grid items-start gap-10 md:grid-cols-2 lg:gap-16">
        <ProductGallery images={p.images} video={p.video_url} name={p.name} />
        <div>
          <Link href={`/collections/${p.category.slug}`} className="kicker hover:underline">{p.category.name}</Link>
          <h1 className="display mt-3 text-[2.1rem] leading-tight lg:text-5xl">{p.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-muted">{p.origin && <span className="font-semibold text-moss">{p.origin}</span>}{rating && <a href="#reviews"><Stars rating={rating} /></a>}</p>
          {p.short_description && <p className="mt-3 text-xl text-muted">{p.short_description}</p>}
          {p.status === "coming_soon" ? <div className="mt-8 max-w-sm rounded-2xl border border-dashed border-gold bg-white p-6"><p className="mb-4 font-semibold">Coming soon</p><NotifyMe productId={p.id} name={p.name} /></div> : <ProductBuy variants={p.variants} productId={p.id} name={p.name} />}
          {p.description && <div className="mt-8 max-w-prose leading-relaxed whitespace-pre-line">{p.description}</div>}
          {facts.length > 0 && <dl className="mt-8 divide-y divide-line border-y border-line">{facts.map(([k, v]) => <div key={k} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{k}</dt><dd className="whitespace-pre-line text-muted">{v}</dd></div>)}</dl>}
        </div>
      </div>
      {reviews.length > 0 && (
        <section id="reviews" className="mt-20 scroll-mt-32"><h2 className="h-section">Reviews from buyers</h2>
          <ul className="mt-4 grid gap-6 sm:grid-cols-2">{reviews.map((r) => <li key={r.id} className="card p-6"><p className="font-bold text-honey">{r.rating} out of 5</p><p className="mt-1">{r.body}</p><p className="mt-2 text-sm text-muted">{r.display_name}, {date(r.created_at)}</p></li>)}</ul>
        </section>
      )}
      {more.length > 0 && <section className="mt-20"><h2 className="h-section mb-8">More from the harvest</h2><ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">{more.map((x) => <li key={x.id}><ProductCard product={x} /></li>)}</ul></section>}
    </Page>
  );
}