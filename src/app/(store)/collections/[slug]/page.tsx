import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Comb } from "@/components/decor";
import { FilterGrid } from "@/components/filter-grid";
import { Page } from "@/components/page";
import { Answers } from "@/components/answers";
import Link from "@/components/link";
import { getAllReviews, getCategories, getProducts } from "@/lib/catalog";
import { Crumbs, pageMeta } from "@/lib/seo";
import { SHELVES } from "@/lib/shop-words";

const SEE = [["/honey-guide", "How to choose a honey"], ["/collections/honey", "All honeys"], ["/collections/combos", "Honey combos"], ["/recipes", "Honey recipes"]];

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = (await getCategories()).find((x) => x.slug === slug);
  const w = SHELVES[slug];
  return c ? pageMeta({ title: w?.title ?? c.name, description: w?.description ?? c.description ?? `${c.name} from MIDNATURE.`, path: `/collections/${slug}`, image: c.image_url ? { url: c.image_url, alt: `${c.name} from MIDNATURE` } : null }) : {};
}

export default async function Collection({ params }: Props) {
  const { slug } = await params;
  const [all, everything, reviews] = await Promise.all([getCategories(), getProducts(), getAllReviews()]);
  const c = all.find((x) => x.slug === slug);
  if (!c) notFound();
  const subs = all.filter((x) => x.parent_id === c.id);
  const products = everything.filter((p) => p.category.id === c.id || p.category.parent_id === c.id);
  const words = SHELVES[slug], over = all.find((x) => x.id === c.parent_id), lead = c.description ?? words?.lead;
  return (
    <>
      <Crumbs trail={[...(over ? [[over.name, `/collections/${over.slug}`] as [string, string]] : []), [words?.h1 ?? c.name, `/collections/${slug}`]]} />
      <div className="forest relative overflow-hidden border-b-4 border-gold text-white"><Comb id="comb-col" />
        <div className="wrap relative flex items-center justify-between gap-5 py-8 sm:min-h-64 sm:gap-8 sm:py-12"><div className="max-w-xl"><h1 className="font-serif text-3xl font-bold sm:text-5xl">{words?.h1 ?? c.name}</h1>{lead && <p className="mt-2 leading-relaxed sm:mt-4 sm:text-lg text-white/85">{lead}</p>}</div>
          {c.image_url && <span className="ring-gold block shrink-0 rounded-full p-1"><span className="relative block size-20 sm:size-44 overflow-hidden rounded-full lg:size-52"><Image src={c.image_url} alt="" fill preload sizes="208px" className="scale-125 object-cover" /></span></span>}</div>
      </div>
      <Page><FilterGrid products={products} filters={subs} ratings={reviews.ratings} empty={`${c.name} is on its way.`} head={<p className="text-muted">{products.length} {products.length === 1 ? "product" : "products"}</p>} />
        {words && <section className="mt-14 grid gap-10 border-t border-line pt-10 sm:mt-20 sm:pt-14 lg:grid-cols-2 lg:gap-20"><div><h2 className="h-section">{words.heading}</h2><div className="mt-5 max-w-prose space-y-4 text-lg leading-relaxed text-muted">{words.text.map((t) => <p key={t}>{t}</p>)}</div>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-semibold">{SEE.filter(([h]) => h !== `/collections/${slug}`).map(([h, t]) => <Link key={h} href={h} className="link">{t}</Link>)}</p></div>
          <Answers list={words.faq} /></section>}
      </Page>
    </>
  );
}
