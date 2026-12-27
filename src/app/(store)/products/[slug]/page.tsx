import { Drawing } from "@/components/drawing";
import type { Metadata } from "next";
import { Droplet } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { NotifyMe } from "@/components/small-forms";
import { Page } from "@/components/page";
import { ProductCard, Stars } from "@/components/product-card";
import { ProductBuy, ProductGallery } from "@/components/product-detail";
import { ReviewCard } from "@/components/review-card";
import { forMembers, getProduct, getProducts, getReviews } from "@/lib/catalog";
import { getClub } from "@/lib/club";
import { siteUrl } from "@/lib/env";
import { date } from "@/lib/format";
import { splitNote } from "@/lib/notebook";

type Props = { params: Promise<{ slug: string }> };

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
  const [reviews, club] = await Promise.all([getReviews(p.id), getClub()]);
  const own = forMembers(p);
  const abs = (u: string) => (u.startsWith("/") ? siteUrl() + u : u);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.short_description ?? p.description ?? undefined, image: p.images.map((i) => abs(i.url)), brand: { "@type": "Brand", name: p.brand },
    ...(p.variants.length && p.status !== "coming_soon" && { offers: p.variants.map((v) => ({ "@type": "Offer", name: v.label, sku: v.sku, price: (v.price_paise / 100).toFixed(2), priceCurrency: "INR", url: `${siteUrl()}/products/${p.slug}`, availability: `https://schema.org/${v.available > 0 ? "InStock" : "OutOfStock"}` })) }),
    ...(reviews.length && { aggregateRating: { "@type": "AggregateRating", ratingValue: (reviews.reduce((n, r) => n + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length } }),
  };
  const facts = [["Ingredients", p.ingredients], ["Storage", p.storage_info], ["Shelf life", p.shelf_life], ["Brand", p.brand]].filter(([, v]) => v);
  const rating = reviews.length ? { count: reviews.length, average: reviews.reduce((n, r) => n + r.rating, 0) / reviews.length } : null;
  const others = (await getProducts()).filter((x) => x.id !== p.id);
  // Packs that hold this honey come first, so the two are easy to find from each other.
  const packs = others.filter((x) => x.contents.some((c) => c.item.slug === p.slug));
  const more = packs.length ? packs.slice(0, 4) : others.filter((x) => x.status !== "coming_soon").slice(0, 4);
  const { story, note } = splitNote(p.description);
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="grid items-start gap-7 md:grid-cols-2 md:gap-10 lg:gap-16">
        <ProductGallery images={p.images} video={p.video_url} name={p.name} />
        <div>
          <Link href={`/collections/${p.category.slug}`} className="kicker hover:underline">{p.category.name}</Link>
          {p.tagline && <p className="mt-3 -mb-2 font-serif text-lg text-honey italic sm:text-xl">{p.tagline}</p>}
          <h1 className="display mt-3 text-[1.8rem] leading-tight sm:text-[2.1rem] lg:text-5xl">{p.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-muted">{p.origin && <span className="font-semibold text-moss">{p.origin}</span>}{rating && <a href="#reviews"><Stars rating={rating} /></a>}</p>
          {p.short_description && <p className="mt-3 text-lg text-muted sm:text-xl">{p.short_description}</p>}
          {p.status === "coming_soon" ? <div className="mt-8 max-w-sm rounded-2xl border border-dashed border-gold bg-white p-6"><p className="font-semibold">Coming soon</p>{p.coming_sizes.length > 0 && <p className="mt-1 text-sm text-muted">{p.coming_sizes.join(", ")}. The price will be here when it goes on sale.</p>}<div className="h-4" /><NotifyMe productId={p.id} name={p.name} /></div> : <ProductBuy variants={p.variants} soon={p.coming_sizes} productId={p.id} name={p.name} club={own ? { only: p.club_only ? "This is only for Harvest Club members." : `Members can buy this first. It reaches the shop on ${date(p.members_until)}.` } : club?.is_open && p.club_discount ? { percent: club.percent_off } : undefined} />}
          {p.highlights.length > 0 && <ul className="mt-8 space-y-2.5">{p.highlights.map((h) => <li key={h} className="flex gap-3"><Droplet aria-hidden size={17} className="mt-1 shrink-0 fill-gold text-gold" />{h}</li>)}</ul>}
          {p.contents.length > 0 && (
            <section className="mt-8"><h2 className="font-semibold">What&apos;s inside</h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">{p.contents.map((c) => <li key={c.item.slug} className="flex items-baseline justify-between gap-4 px-4 py-3"><span><Link href={`/products/${c.item.slug}`} className="link font-medium">{c.item.name}</Link>{c.item.short_description && <span className="block text-sm text-muted">{c.item.short_description}</span>}</span><span className="shrink-0 text-sm font-semibold">{c.quantity > 1 && `${c.quantity} × `}{c.size_label}</span></li>)}</ul>
            </section>
          )}
          {!p.tagline && p.description && <div className="mt-8 max-w-prose leading-relaxed whitespace-pre-line">{p.description}</div>}
          {facts.length > 0 && <dl className="mt-8 divide-y divide-line border-y border-line">{facts.map(([k, v]) => <div key={k} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{k}</dt><dd className="whitespace-pre-line text-muted">{v}</dd></div>)}</dl>}
        </div>
      </div>
      {(p.tagline || p.story_image_url) && (
        <section className={`relative isolate mt-14 overflow-hidden sm:mt-20 ${p.story_image_url ? "grid items-center gap-7 md:grid-cols-2 md:gap-14" : "rounded-3xl bg-sand px-6 pt-12 pb-44 sm:px-12 sm:pt-16 sm:pb-56"}`}>
          {p.story_image_url ? <span className="relative block aspect-[3/2] overflow-hidden rounded-3xl bg-sand"><Image src={p.story_image_url} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" /></span> : <Drawing name={(["village", "lotus", "grass"] as const)[p.sort_order % 3]} className="inset-x-0 bottom-0 -z-10 h-40 w-full opacity-30 sm:h-52" />}
          <div className={p.story_image_url ? "" : "mx-auto max-w-2xl"}><h2 className="display text-3xl sm:text-4xl">{p.tagline || p.name}</h2>{p.tagline && story && <div className="mt-5 max-w-prose text-lg leading-relaxed whitespace-pre-line">{story}</div>}
            {p.tagline && note && <figure className="mt-7 flex max-w-prose items-start gap-4"><Image src="/images/mihi-face.jpg" alt="" width={56} height={56} className="size-14 shrink-0 rounded-full border border-gold/50 object-cover" /><div><blockquote className="font-serif text-lg leading-relaxed text-brand italic">{note}</blockquote><figcaption className="mt-1 text-sm text-muted">From MIHI&apos;s notebook</figcaption></div></figure>}</div>
        </section>
      )}
      {reviews.length > 0 && (
        <section id="reviews" className="mt-14 scroll-mt-32 sm:mt-20"><h2 className="h-section">Reviews from buyers</h2>
          <ul className="mt-4 grid gap-6 sm:grid-cols-2">{reviews.map((r) => <li key={r.id}><ReviewCard r={r} /></li>)}</ul>
        </section>
      )}
      {more.length > 0 && <section className="mt-14 sm:mt-20"><h2 className="h-section mb-6 sm:mb-8">{packs.length ? `${p.name}, in good company` : "More from the harvest"}</h2><ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:gap-7 xl:grid-cols-4">{more.map((x) => <li key={x.id}><ProductCard product={x} /></li>)}</ul></section>}
    </Page>
  );
}