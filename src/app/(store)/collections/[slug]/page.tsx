import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Comb } from "@/components/decor";
import { FilterGrid } from "@/components/filter-grid";
import { Page } from "@/components/page";
import { getAllReviews, getCategories, getProducts } from "@/lib/catalog";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = (await getCategories()).find((x) => x.slug === slug);
  return c ? { title: c.name, description: c.description ?? `${c.name} from MIDNATURE.`, alternates: { canonical: `/collections/${slug}` }, openGraph: { title: c.name, images: c.image_url ? [c.image_url] : [] } } : {};
}

export default async function Collection({ params }: Props) {
  const { slug } = await params;
  const all = await getCategories();
  const c = all.find((x) => x.slug === slug);
  if (!c) notFound();
  const subs = all.filter((x) => x.parent_id === c.id);
  const [products, reviews] = await Promise.all([getProducts({ categoryIds: [c.id, ...subs.map((x) => x.id)] }), getAllReviews()]);
  return (
    <>
      <div className="forest relative overflow-hidden border-b-4 border-gold text-white"><Comb id="comb-col" />
        <div className="wrap relative flex items-center justify-between gap-5 py-8 sm:min-h-64 sm:gap-8 sm:py-12"><div className="max-w-xl"><h1 className="font-serif text-3xl font-bold sm:text-5xl">{c.name}</h1>{c.description && <p className="mt-2 leading-relaxed sm:mt-4 sm:text-lg text-white/85">{c.description}</p>}</div>
          {c.image_url && <span className="ring-gold block shrink-0 rounded-full p-1"><span className="relative block size-20 sm:size-44 overflow-hidden rounded-full lg:size-52"><Image src={c.image_url} alt="" fill preload sizes="208px" className="scale-125 object-cover" /></span></span>}</div>
      </div>
      <Page><FilterGrid products={products} filters={subs} ratings={reviews.ratings} empty={`${c.name} is on its way.`} head={<p className="text-muted">{products.length} {products.length === 1 ? "product" : "products"}</p>} /></Page>
    </>
  );
}
