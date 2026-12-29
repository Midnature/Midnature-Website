import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { RecipeArt } from "@/components/recipe-art";
import { getProduct, getRecipes } from "@/lib/catalog";
import { Crumbs, Ld, absolute, pageMeta } from "@/lib/seo";
import { RECIPE_HONEY } from "@/lib/shop-words";

type Props = { params: Promise<{ slug: string }> };
const find = async (p: Props["params"]) => { const { slug } = await p; return (await getRecipes()).find((r) => r.slug === slug); };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await find(params);
  return r ? pageMeta({ title: `${r.title} Recipe`, description: `${r.summary} Ready in ${r.minutes} minutes, with ingredients and step-by-step method.`, path: `/recipes/${r.slug}`, image: r.image_url ? { url: r.image_url, alt: r.title } : null }) : {};
}

export default async function RecipePage({ params }: Props) {
  const jar = RECIPE_HONEY[(await params).slug];
  const [r, honey] = await Promise.all([find(params), jar ? getProduct(jar) : null]);
  if (!r) notFound();
  // Search engines only accept a recipe with a photo of the dish.
  const ld = r.image_url && { "@type": "Recipe", name: r.title, description: r.summary, totalTime: `PT${r.minutes}M`, recipeCategory: r.kind, recipeIngredient: r.ingredients, recipeInstructions: r.steps.map((text) => ({ "@type": "HowToStep", text })), author: { "@type": "Organization", name: "MIDNATURE" }, image: [absolute(r.image_url)] };
  return (
    <Page>
      {ld && <Ld data={ld} />}<Crumbs trail={[["Honey recipes", "/recipes"], [r.title, `/recipes/${r.slug}`]]} />
      <Link href="/recipes" className="kicker hover:underline">Recipe journal</Link>
      <div className="mt-6 grid items-center gap-10 lg:grid-cols-2"><div><h1 className="display text-4xl leading-tight lg:text-5xl">{r.title}</h1><p className="mt-4 text-xl text-muted">{r.summary}</p><p className="mt-4 font-semibold text-honey">{r.minutes} minutes, {r.kind.toLowerCase()}</p></div>
        <div className="relative aspect-[8/5] overflow-hidden rounded-3xl">{r.image_url ? <Image src={r.image_url} alt={r.title} fill preload sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" /> : <RecipeArt slug={r.slug} />}</div></div>
      <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1fr_1.6fr]"><section className="rounded-3xl bg-sand p-8"><h2 className="display text-2xl">You need</h2><ul className="mt-4 divide-y divide-line">{r.ingredients.map((i) => <li key={i} className="py-2.5">{i}</li>)}</ul></section>
        <section><h2 className="display text-2xl">Method</h2><ol className="mt-4 space-y-6">{r.steps.map((s, i) => <li key={i} className="flex gap-4 text-lg leading-relaxed"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-gold-light">{i + 1}</span>{s}</li>)}</ol>{honey && <p className="mt-8 text-lg">The honey for it: <Link href={`/products/${honey.slug}`} className="link font-semibold">{honey.name}</Link>{honey.short_description && `. ${honey.short_description}.`}</p>}<p className="mt-8 border-t border-line pt-5 text-sm text-muted">Honey isn&apos;t suitable for babies under 12 months.</p></section></div>
    </Page>
  );
}
