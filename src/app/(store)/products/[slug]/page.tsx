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
import { Answers } from "@/components/answers";
import { forMembers, getProduct, getProductPage, getRecipes, getStore } from "@/lib/catalog";
import { getClub } from "@/lib/club";
import { Crumbs, Ld, absolute, orgId, pageMeta } from "@/lib/seo";
import { ASKED, PHOTO_ALT, RECIPE_HONEY } from "@/lib/shop-words";
import { date } from "@/lib/format";
import { splitNote } from "@/lib/notebook";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  const title = p.seo_title || p.name;
  const description = p.seo_description || p.short_description || p.description?.slice(0, 155) || `${p.name} from MIDNATURE.`;
  const pic = p.images[0];
  return pageMeta({ title, description, path: `/products/${p.slug}`, image: pic ? { url: pic.url, alt: pic.alt || p.name } : null });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params, tried = Object.values(RECIPE_HONEY).includes(slug);
  // Everything at once: each question to the database is a trip to Mumbai, however far away the page is drawn.
  const [{ product: p, products, reviews: found }, club, { settings: s }, allRecipes] = await Promise.all([getProductPage(slug), getClub(), getStore(), tried ? getRecipes() : []]);
  if (!p) notFound();
  const reviews = found.map(({ id, display_name, location, image_url, rating, body, created_at }) => ({ id, display_name, location, image_url, rating, body, created_at }));
  const own = forMembers(p), { story, note } = splitNote(p.description), asked = ASKED[p.slug];
  const recipes = allRecipes.filter((r) => RECIPE_HONEY[r.slug] === p.slug);
  const rating = reviews.length ? { count: reviews.length, average: reviews.reduce((n, r) => n + r.rating, 0) / reviews.length } : null;
  const url = absolute(`/products/${p.slug}`), sold = p.status !== "coming_soon" && p.variants.length > 0;
  // One flat delivery price can be stated; a price that depends on the size of the order can't.
  const flat = !s.shipping_fee_paise || !s.free_shipping_over_paise;
  // Not until it is on sale: a product with neither a price nor a review is an error to search engines.
  const ld = sold && {
    "@type": "Product", "@id": `${url}#product`, name: p.name, url, description: story || p.short_description || undefined, image: p.images.map((i) => absolute(i.url)), brand: { "@type": "Brand", name: p.brand }, category: p.category.name,
    offers: p.variants.map((v) => ({ "@type": "Offer", name: `${p.name}, ${v.label}`, sku: v.sku, url, price: (v.price_paise / 100).toFixed(2), priceCurrency: "INR", itemCondition: "https://schema.org/NewCondition", availability: `https://schema.org/${v.available > 0 ? "InStock" : "OutOfStock"}`, seller: { "@type": "Organization", "@id": orgId(), name: "MIDNATURE" },
      ...(flat && { shippingDetails: { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: ((s.shipping_fee_paise ?? 0) / 100).toFixed(2), currency: "INR" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" } } }) })),
    ...(rating && { aggregateRating: { "@type": "AggregateRating", ratingValue: rating.average.toFixed(1), reviewCount: rating.count }, review: reviews.slice(0, 10).map((r) => ({ "@type": "Review", author: { "@type": "Person", name: r.display_name }, datePublished: r.created_at.slice(0, 10), reviewBody: r.body, reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 } })) }),
  };
  const facts = [["Ingredients", p.ingredients], ["Storage", p.storage_info], ["Shelf life", p.shelf_life], ["Brand", p.brand]].filter(([, v]) => v);
  const others = products.filter((x) => x.id !== p.id);
  // Packs that hold this honey come first, so the two are easy to find from each other.
  const packs = others.filter((x) => x.contents.some((c) => c.item.slug === p.slug));
  const more = packs.length ? packs.slice(0, 4) : others.filter((x) => x.status !== "coming_soon").slice(0, 4);
  return (
    <Page>
      {ld && <Ld data={ld} />}<Crumbs trail={[["Shop", "/shop"], [p.category.name, `/collections/${p.category.slug}`], [p.name, `/products/${p.slug}`]]} />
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
          {p.story_image_url ? <span className="relative block aspect-[3/2] overflow-hidden rounded-3xl bg-sand"><Image src={p.story_image_url} alt={PHOTO_ALT[p.story_image_url] ?? ""} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" /></span> : <Drawing name={(["village", "lotus", "grass"] as const)[p.sort_order % 3]} className="inset-x-0 bottom-0 -z-10 h-40 w-full opacity-30 sm:h-52" />}
          <div className={p.story_image_url ? "" : "mx-auto max-w-2xl"}><h2 className="display text-3xl sm:text-4xl">{p.tagline || p.name}</h2>{p.tagline && story && <div className="mt-5 max-w-prose text-lg leading-relaxed whitespace-pre-line">{story}</div>}
            {p.tagline && note && <figure className="mt-7 flex max-w-prose items-start gap-4"><Image src="/images/mihi-face.jpg" alt="" width={56} height={56} className="size-14 shrink-0 rounded-full border border-gold/50 object-cover" /><div><blockquote className="font-serif text-lg leading-relaxed text-brand italic">{note}</blockquote><figcaption className="mt-1 text-sm text-muted">From MIHI&apos;s notebook</figcaption></div></figure>}</div>
        </section>
      )}
      {reviews.length > 0 && (
        <section id="reviews" className="mt-14 scroll-mt-32 sm:mt-20"><h2 className="h-section">Reviews from buyers</h2>
          <ul className="mt-4 grid gap-6 sm:grid-cols-2">{reviews.map((r) => <li key={r.id}><ReviewCard r={r} /></li>)}</ul>
        </section>
      )}
      {asked && (
        <section className="mt-14 grid gap-6 sm:mt-20 lg:grid-cols-[1fr_1.7fr] lg:gap-20"><div><h2 className="h-section">About {p.name}</h2><p className="mt-4 text-muted">Still deciding? <Link href="/honey-guide" className="link">How to choose a honey</Link></p>
          {recipes.length > 0 && <p className="mt-2 text-muted">Cook with it: {recipes.map((r, i) => <span key={r.slug}>{i > 0 && ", "}<Link href={`/recipes/${r.slug}`} className="link">{r.title}</Link></span>)}</p>}</div><Answers list={asked} /></section>
      )}
      {more.length > 0 && <section className="mt-14 sm:mt-20"><h2 className="h-section mb-6 sm:mb-8">{packs.length ? `${p.name}, in good company` : "More from the harvest"}</h2><ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:gap-7 xl:grid-cols-4">{more.map((x) => <li key={x.id}><ProductCard product={x} /></li>)}</ul></section>}
    </Page>
  );
}