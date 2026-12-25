import type { Metadata } from "next";
import { ArrowRight, Camera, Check, Clock, Droplets, FileCheck2, FlaskConical, Leaf, PackageSearch, ReceiptText, ShieldCheck, Sparkles, Sprout, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { Clouds, Comb, FlyingBee, Hexes, Mandala } from "@/components/decor";
import { Drawing } from "@/components/drawing";
import { FilterGrid } from "@/components/filter-grid";
import { Hero } from "@/components/hero";
import { Head } from "@/components/page";
import { ProductCard } from "@/components/product-card";
import { AskMihi } from "@/components/ask-mihi";
import { LastOrder } from "@/components/last-order";
import { Rail } from "@/components/rail";
import { ReviewCard } from "@/components/review-card";
import { VideoCard } from "@/components/ugc-videos";
import { WelcomeOffer } from "@/components/welcome-offer";
import { RecipeCard } from "@/components/recipe-card";
import { Reveal } from "@/components/reveal";
import { NotifyMe } from "@/components/small-forms";
import { getAllReviews, getCategories, getChatIntro, getLabReports, getPlans, getProducts, getRecipes, getStore, getUgcVideos, getWelcomeOffer } from "@/lib/catalog";
import { siteUrl } from "@/lib/env";
import { date, rupees } from "@/lib/format";


const STORY = [
  { n: 1, t: "The disconnect", d: "Pesticides and single-crop farming strip wildflower habitat across rural India.", c: "bg-bad-wash text-bad" },
  { n: 2, t: "Lost pollinators", d: "When forests shrink, honeybees go with them, and so do the crops that depend on them.", c: "bg-gold-wash text-honey" },
  { n: 3, t: "Ethical harvest", d: "We work with traditional forest collectors who leave enough honey behind for the bees.", c: "bg-good-wash text-good" },
  { n: 4, t: "Reviving together", d: "Every jar carries a flower seed to plant, so each kitchen helps bring bees home.", c: "bg-brand text-gold-light" },
];
const CHECKS = [
  { icon: FlaskConical, t: "C3 and C4 tests", d: "Show whether cane, corn or rice syrup has been mixed in." },
  { icon: Droplets, t: "Moisture", d: "Low moisture keeps raw honey from fermenting in the jar." },
  { icon: ShieldCheck, t: "Antibiotic residue", d: "Checks what the hives may have been treated with." },
  { icon: Leaf, t: "Origin", d: "Pollen under a microscope says which flowers made it." },
];

export const metadata: Metadata = {
  title: { absolute: "MIDNATURE | Honey, honey combos and ghee" },
  description: "Honey from MIDNATURE, from light and floral to dark and rich. Honey combos, gifting, simple recipes and lab reports by batch, delivered across India.",
  alternates: { canonical: "/" },
};

export default async function Home() {
  const [{ settings }, categories, products, plans, recipes, reports, reviews, videos, offer, chat] = await Promise.all([getStore(), getCategories(), getProducts(), getPlans(), getRecipes(), getLabReports(), getAllReviews(), getUgcVideos(), getWelcomeOffer(), getChatIntro()]);
  const inTree = (slug: string) => {
    const c = categories.find((x) => x.slug === slug);
    return c ? products.filter((p) => p.category.id === c.id || p.category.parent_id === c.id) : [];
  };
  const honey = inTree("honey").slice(0, 8);
  const combos = inTree("combos");
  const story = honey.find((p) => p.story_image_url && p.tagline);
  const pantry = inTree("ghee").slice(0, 6);
  const honeyId = categories.find((c) => c.slug === "honey")?.id;
  const circles = categories.filter((c) => c.image_url).slice(0, 6);
  const best = (id: string) => Math.max(0, ...products.filter((p) => p.category.id === id || p.category.parent_id === id).flatMap((p) => p.variants.map((v) => Math.floor(((v.mrp_paise - v.price_paise) * 100) / v.mrp_paise))));
  const soon = (id: string) => { const l = products.filter((p) => p.category.id === id); return l.length > 0 && l.every((p) => p.status === "coming_soon"); };
  const report = reports[0];
  const org = { "@context": "https://schema.org", "@type": "Organization", name: "MIDNATURE", url: siteUrl(), ...(settings.instagram_url && { sameAs: [settings.instagram_url] }) };
  const trust = [
    { icon: Wallet, t: "Safe checkout", d: settings.cod_enabled ? "UPI and cards, and cash on delivery for members" : "UPI, cards and net banking" },
    { icon: PackageSearch, t: "Follow every order", d: "From packing to your door" },
    { icon: ReceiptText, t: "Proper bills", d: "Download an invoice for every order" },
    { icon: FileCheck2, t: "Open lab reports", d: "Published here as they come in" },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org).replace(/</g, "\\u003c") }} />
      <Hero />
      <LastOrder />
      {offer && <WelcomeOffer o={offer} />}

      <section aria-label="Shop by collection" className="relative overflow-hidden border-b border-line bg-white py-7 sm:py-12 lg:py-16">
        <Clouds className="top-8 right-[8%] hidden w-64 text-brand/10 lg:block" />
        <FlyingBee className="right-[10%] bottom-8 hidden xl:block" box={[260, 60]} path="M5 35C60 5 90 55 140 35S210 5 250 25" size={30} />
        <ul className="wrap relative flex snap-x scroll-px-5 gap-4 overflow-x-auto pt-2 pb-1 [scrollbar-width:none] sm:justify-center sm:gap-12">
          {circles.map((c) => (
            <li key={c.id} className="shrink-0 snap-start">
              <Link href={`/collections/${c.slug}`} className="group block w-19 text-center sm:w-32">
                <span className="relative block">
                  <span className="ring-gold block rounded-full p-[3px] transition-transform duration-500 ease-soft group-hover:rotate-12"><span className="block rounded-full bg-white p-1"><span className="relative block aspect-square overflow-hidden rounded-full"><Image src={c.image_url!} alt="" fill sizes="128px" className="scale-125 object-cover transition-transform duration-500 ease-soft group-hover:-rotate-12" /></span></span></span>
                  {soon(c.id) ? <span className="absolute -top-1 right-0 rounded-full bg-gold px-2 py-0.5 text-[0.68rem] font-bold text-brand-dark">Soon</span> : best(c.id) > 0 && <span className="absolute -top-1 right-0 rounded-full bg-brand px-2 py-0.5 text-[0.68rem] font-bold text-gold-light">-{best(c.id)}%</span>}
                </span>
                <span className="mt-2 block text-sm font-semibold decoration-gold sm:mt-3 sm:text-base decoration-2 underline-offset-4 group-hover:underline">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="relative overflow-hidden py-11 sm:py-16 lg:py-24">
        <Drawing name="lotus" className="inset-x-0 bottom-0 h-28 w-full opacity-[0.16] sm:h-52 lg:h-72" />
        <div className="wrap relative">
          <FilterGrid products={honey} ratings={reviews.ratings} filters={categories.filter((c) => c.parent_id === honeyId)} empty="Our first jars are on their way."
            head={<Head kicker="Shop our harvest" title="The Honey Collection" text="Four honeys, each with a character of its own, from pale and floral to dark and rich." />} />
          <p className="mt-7 text-center sm:mt-10"><Link href="/shop" className="pill-line">See everything we make<ArrowRight aria-hidden size={17} className="text-gold" /></Link></p>
        </div>
      </section>

      {combos.length > 0 && (
        <section className="relative overflow-hidden bg-white py-11 sm:py-16 lg:py-24">
          <Hexes className="top-4 right-6 hidden w-40 lg:block" />
          <div className="wrap relative">
            <Rail label="combos" head={<Head kicker="Better together" title="Honey Combos & The Big Basket" text="Two honeys side by side, or all four in one basket." />}>
              {combos.map((p) => <li key={p.id} className="w-[62vw] shrink-0 sm:w-[23rem]"><ProductCard product={p} rating={reviews.ratings[p.id]} /></li>)}
            </Rail>
          </div>
        </section>
      )}

      {pantry.length > 0 && (
        <section className="relative overflow-hidden py-11 sm:py-16 lg:py-24">
          <Drawing name="village" className="inset-x-0 bottom-0 h-28 w-full opacity-[0.16] sm:h-56 lg:h-80" />
          <div className="wrap relative pb-20 sm:pb-40 lg:pb-56">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
              <Head kicker={pantry.every((p) => p.status === "coming_soon") ? "Launching soon" : "From the kitchen"} title="Ghee & Pantry" text="Traditional kitchen essentials, made with the same care as our honey." />
              {pantry.every((p) => p.status === "coming_soon") && <span className="inline-flex items-center gap-2 rounded-full border border-gold/50 bg-gold-wash px-5 py-2 text-sm font-bold"><Clock aria-hidden size={17} />Coming soon</span>}
            </div>
            <ul className="grid gap-3 sm:gap-6 md:grid-cols-3 lg:gap-8">
              {pantry.map((p, i) => {
                const Icon = [Sparkles, Droplets, Leaf][i % 3];
                return p.status === "coming_soon" ? (
                  <li key={p.id} className="flex flex-col items-center overflow-hidden rounded-2xl border border-dashed border-gold/70 bg-white p-8 text-center max-md:grid max-md:grid-cols-[5rem_1fr] max-md:items-start max-md:gap-x-4 max-md:p-4 max-md:text-left">
                    {p.images[0] ? <span className="ring-gold rounded-full p-[3px] max-md:row-span-3"><span className="relative block size-28 max-md:size-[4.6rem] overflow-hidden rounded-full"><Image src={p.images[0].url} alt="" fill sizes="112px" className="scale-125 object-cover" /></span></span> : <span className="grid size-28 place-items-center rounded-full border border-gold/50 bg-gold-wash text-honey max-md:row-span-3 max-md:size-20"><Icon aria-hidden size={36} strokeWidth={1.6} /></span>}
                    <h3 className="display mt-5 text-xl max-md:mt-0 max-md:text-lg">{p.name}</h3><p className="mt-2 mb-6 text-muted max-md:mt-1 max-md:mb-3 max-md:text-[0.95rem]">{p.short_description}</p><div className="mt-auto w-full max-w-60"><NotifyMe productId={p.id} name={p.name} /></div>
                  </li>
                ) : <li key={p.id}><ProductCard product={p} rating={reviews.ratings[p.id]} /></li>;
              })}
            </ul>
          </div>
        </section>
      )}

      {plans.length > 0 && (
        <section id="club" className="relative overflow-hidden border-t border-line bg-sand/60 py-11 sm:py-16 lg:py-24">
          <div className="wrap relative">
            <Head mid kicker="Harvest Club" title="Subscribe & Save Every Month" text={<>Pause, skip or cancel any time. <strong className="rounded-full bg-gold-wash px-3 py-1 text-base font-bold whitespace-nowrap text-brand">Cash on delivery</strong></>} />
            <ul className={`mx-auto mt-14 grid items-stretch gap-8 ${plans.length === 1 ? "max-w-md" : plans.length === 2 ? "max-w-4xl lg:grid-cols-2" : "lg:grid-cols-3"}`}>
              {plans.map((p) => {
                const hi = p.is_highlighted;
                return (
                  <li key={p.id} className={`relative flex flex-col rounded-3xl p-7 lg:p-9 ${hi ? "forest border-2 border-gold text-white" : "border border-line bg-white"}`}>
                    {hi && <span className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-gold px-5 py-1.5 text-xs font-bold tracking-wide whitespace-nowrap text-brand-dark uppercase">Our pick</span>}
                    {p.kicker && <p className={`text-[0.8rem] font-bold tracking-wide uppercase ${hi ? "text-gold-light" : "text-moss"}`}>{p.kicker}</p>}
                    <h3 className={`font-serif text-2xl font-bold ${hi ? "text-white" : "text-brand"}`}>{p.name}</h3>
                    <p className="mt-4"><span className={`text-4xl font-bold ${hi ? "text-gold-light" : ""}`}>{rupees(p.variant.price_paise)}</span> <span className={hi ? "text-white/75" : "text-muted"}>/ {p.period_label}</span></p>
                    {p.description && <p className={`mt-3 ${hi ? "text-white/85" : "text-muted"}`}>{p.description}</p>}
                    <ul className="mt-6 mb-8 space-y-3">{p.features.map((f) => <li key={f} className="flex gap-3"><Check aria-hidden size={19} className="mt-0.5 shrink-0 text-gold" />{f}</li>)}</ul>
                    {p.variant.available > 0 && settings.cod_enabled ? <Link href={`/club/${p.id}`} className={`mt-auto ${hi ? "pill-gold" : "pill-green"} rounded-xl!`}>Join {p.name}</Link> : <p className={`mt-auto rounded-xl border py-3 text-center font-semibold ${hi ? "border-white/25 text-white/80" : "border-line text-muted"}`}>Opening soon</p>}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {story && (
        <section aria-labelledby="collection-story" className="bg-white py-11 sm:py-16 lg:py-24">
          <div className="wrap grid items-center gap-8 md:grid-cols-2 lg:gap-20">
            <span className="relative block aspect-[3/2] overflow-hidden rounded-3xl bg-sand"><Image src={story.story_image_url!} alt="" fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" /></span>
            <div><h2 id="collection-story" className="h-section">Four honeys, four characters</h2>
              <ul className="mt-5 divide-y divide-line border-y border-line sm:mt-7">{honey.filter((p) => p.tagline).map((p) => <li key={p.id}><Link href={`/products/${p.slug}`} className="group block py-4"><span className="display block text-xl decoration-gold decoration-2 underline-offset-4 group-hover:underline sm:text-2xl">{p.tagline}</span><span className="mt-0.5 block text-muted">{p.name}. {p.short_description}</span></Link></li>)}</ul></div>
          </div>
        </section>
      )}

      {chat && (
        <section aria-labelledby="meet-mihi" className="relative overflow-hidden bg-sand py-11 sm:py-16 lg:py-24">
          <Drawing name="grass" className="inset-x-0 bottom-0 h-20 w-full opacity-[0.13] sm:h-36" />
          <div className="wrap relative grid items-center gap-8 md:grid-cols-[4fr_5fr] lg:gap-20">
            <div><p className="kicker">The little wonder seeker</p><h2 id="meet-mihi" className="h-section mt-3">Meet MIHI</h2>
              <blockquote className="mt-4 font-serif text-xl leading-relaxed text-brand italic sm:text-2xl">“The world is full of little wonders. I just happen to notice them.”</blockquote>
              <div className="mt-4 max-w-prose space-y-3 leading-relaxed text-muted sm:text-lg"><p>Meet Mihi — the curious little soul behind MIDNATURE. She finds stories in nature, discovers the beauty in little things, and brings us closer to the wonders of the natural world.</p><p>With her camera, notebook and endless curiosity, she&apos;s here to explore, share and help you discover something wonderful.</p></div><AskMihi /></div>
            <span className="relative block aspect-[3/2] overflow-hidden rounded-3xl"><Image src="/images/mihi.jpg" alt="Drawing of MIHI in a garden, holding a camera and smiling up at a small bird" fill sizes="(min-width: 768px) 55vw, 100vw" className="object-cover" /></span>
          </div>
        </section>
      )}

      <section className="relative isolate overflow-hidden py-11 sm:py-16 lg:py-28">
        <Image src="/images/field.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover" /><div className="absolute inset-0 -z-10 bg-linear-to-b from-cream/90 via-cream/60 to-cream/20" />
        <div className="wrap">
          <Reveal><Head mid kicker="Our nature storyboard" title="From Loss to Revival" text={<span className="text-ink">What modern farming does to pollinators, and what a jar of MIDNATURE can do about it.</span>} /></Reveal>
          <ol className="mt-7 grid grid-cols-2 gap-3 sm:mt-12 sm:gap-5 lg:gap-7 xl:grid-cols-4">
            {STORY.map((s, i) => <li key={s.n}><Reveal delay={i * 0.08} className="h-full rounded-2xl bg-white p-4 sm:p-7 shadow-[0_20px_50px_-30px_rgba(16,52,42,0.6)]"><span className={`grid size-9 place-items-center rounded-full font-bold sm:size-11 ${s.c}`}>{s.n}</span><h3 className="display mt-3 text-base sm:mt-4 sm:text-xl">{s.t}</h3><p className="mt-1.5 text-sm leading-relaxed text-muted sm:mt-2 sm:text-base">{s.d}</p></Reveal></li>)}
          </ol>
          <div className="forest relative mt-5 flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-3xl border border-gold/60 p-6 sm:mt-10 sm:gap-8 sm:p-8 text-white lg:p-11">
            <Comb id="comb-campaign" />
            <div className="relative max-w-2xl"><p className="flex items-center gap-2.5 font-semibold text-gold-light"><Sprout aria-hidden size={19} />#GrowWithMIDNATURE</p><h3 className="mt-2 font-serif text-2xl font-bold sm:mt-3 sm:text-3xl lg:text-4xl">One jar, one bee-friendly flower</h3><p className="mt-2 leading-relaxed text-white/85 sm:mt-3 sm:text-lg">Look for the seed packet with your jar: marigold, sunflower or tulsi. Plant it, then share a photo with #GrowWithMIDNATURE.</p></div>
            {settings.seeds_shared ? <p className="relative rounded-2xl border border-gold/40 bg-white/10 px-8 py-5 text-center"><span className="block font-serif text-4xl font-bold text-gold-light">{settings.seeds_shared.toLocaleString("en-IN")}</span>seeds shared so far</p> : <Link href="/our-story" className="pill-gold relative">Read our story</Link>}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-white py-11 sm:py-16 lg:py-24">
        <Mandala className="-top-16 -left-36 w-96 text-gold/30" /><Mandala className="-right-40 -bottom-40 w-96 text-brand/15" />
        <div className="wrap relative grid items-stretch gap-10 lg:grid-cols-[5fr_7fr]">
          <div className="rounded-3xl border border-line bg-sand p-5 sm:p-8 lg:p-10">
            <p className="flex items-center gap-2.5 text-[0.85rem] font-bold tracking-[0.14em] text-honey uppercase"><ShieldCheck aria-hidden size={19} />{report ? "Latest lab report" : "Lab reports"}</p>
            <h2 className="display mt-2 text-2xl sm:mt-3 sm:text-3xl lg:text-4xl">{report ? report.title : "Don’t take our word for it"}</h2>
            <p className="mt-2 leading-relaxed text-muted sm:mt-4 sm:text-lg">{report ? [report.batch_number && `Batch ${report.batch_number}.`, report.lab_name && `Tested by ${report.lab_name}.`, report.tested_on && date(report.tested_on) + "."].filter(Boolean).join(" ") : "We publish each lab report as it comes in, so you can read the numbers yourself. Here is what to look for."}</p>
            <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-7 sm:gap-4">
              {report?.results.length ? report.results.slice(0, 6).map((r) => <div key={r.label} className="rounded-2xl bg-white p-3 sm:p-4"><dt className="font-semibold">{r.label}</dt><dd className="text-good">{r.value}</dd></div>)
                : CHECKS.map(({ icon: Icon, t, d }) => <div key={t} className="rounded-2xl bg-white p-3 sm:p-4"><dt className="flex items-center gap-2 text-sm font-semibold sm:text-base"><Icon aria-hidden size={17} className="shrink-0 text-gold" />{t}</dt><dd className="mt-1 text-sm text-muted">{d}</dd></div>)}
            </dl>
            <Link href="/lab-reports" className="pill-green mt-7">{report ? "Read the reports" : "How we test"}<ArrowRight aria-hidden size={17} className="text-gold" /></Link>
          </div>
          <div className="flex flex-col">
            <p className="kicker">From our table to yours</p>
            <h2 className="display mt-2 text-2xl sm:mt-3 sm:text-3xl lg:text-4xl">{reviews.latest.length ? "Every review is from a buyer" : "Be our first story"}</h2>
              <div className="relative mt-5 flex min-h-72 sm:mt-7 sm:min-h-80 flex-1 items-end overflow-hidden rounded-3xl bg-brand"><Image src="/images/pour.jpg" alt="Honey pouring from a wooden dipper into a MIDNATURE jar" fill sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover object-[80%_50%]" /><div className="absolute inset-0 bg-linear-to-t from-brand-dark/95 via-brand-dark/70 to-transparent sm:from-brand-dark/90 sm:via-brand-dark/25" /><div className="relative p-5 text-white sm:p-8"><p className="max-w-sm sm:text-lg leading-relaxed">Only people who have bought and received a jar can leave a review here, so every one you read will be real.</p><Link href="/collections/honey" className="pill-gold mt-5">Choose your jar</Link></div></div>
          </div>
        </div>
        <ul className="wrap relative mt-8 grid grid-cols-2 gap-x-4 overflow-hidden sm:mt-14 sm:gap-px lg:grid-cols-4">{trust.map(({ icon: Icon, t, d }) => <li key={t} className="flex items-start gap-3 border-t border-line py-4 max-sm:flex-col max-sm:gap-2 sm:items-center sm:gap-4 sm:py-5"><span className="grid size-10 sm:size-12 shrink-0 place-items-center rounded-full bg-gold-wash text-honey"><Icon aria-hidden size={21} /></span><span><strong className="block">{t}</strong><span className="text-sm text-muted">{d}</span></span></li>)}</ul>
      </section>

      {reviews.latest.length > 0 && (
        <section id="reviews" className="wrap py-11 sm:py-16">
          <Rail label="reviews" head={<Head kicker="From our table to yours" title="Real Stories From Our Harvest Family" />}>{reviews.latest.map((r) => <li key={r.id} className="w-[17.5rem] max-w-[82vw] shrink-0 sm:w-[21rem]"><ReviewCard r={r} /></li>)}</Rail>
        </section>
      )}
      {videos.length > 0 && (
        <section id="videos" className="bg-sand py-11 sm:py-16">
          <div className="wrap"><Rail label="videos" head={<Head kicker="In real kitchens" title="Made With MIDNATURE" />}>{videos.map((v) => <li key={v.id} className="w-[58vw] max-w-60 shrink-0"><VideoCard v={v} /></li>)}</Rail></div>
        </section>
      )}

      {recipes.length > 0 && (
        <section className="relative overflow-hidden bg-linear-to-b from-good-wash to-cream py-11 sm:py-16 lg:py-24">
          <div className="wrap relative">
            <Rail label="recipes" head={<Head kicker="Recipe journal" title="Simple Daily Recipes" text="Easy ways to put a spoon of raw honey into an ordinary day." />}>{recipes.map((r) => <li key={r.id} className="w-[70vw] shrink-0 sm:w-[23rem]"><RecipeCard recipe={r} /></li>)}</Rail>
          </div>
        </section>
      )}

      {settings.instagram_url && (
        <section className="bg-white py-16">
          <div className="wrap"><div className="mb-8 flex flex-wrap items-end justify-between gap-5"><Head kicker="Instagram" title="Life around the jar" /><a href={settings.instagram_url} className="pill-line"><Camera aria-hidden size={18} />Follow MIDNATURE</a></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{["jarfield", "acacia-sundarban", "pour", "sidr"].map((k) => <a key={k} href={settings.instagram_url} aria-label="Open MIDNATURE on Instagram" className="group relative aspect-square overflow-hidden rounded-2xl"><Image src={`/images/${k}.jpg`} alt="" fill sizes="(min-width: 1024px) 24vw, 48vw" className="object-cover object-[72%_50%] transition-transform duration-700 ease-soft group-hover:scale-105" /></a>)}</div></div>
        </section>
      )}
    </>
  );
}
