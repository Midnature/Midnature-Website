import { Clock } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import type { Recipe } from "@/lib/catalog";
import { RecipeArt } from "./recipe-art";

export function RecipeCard({ recipe: r }: { recipe: Recipe }) {
  return (
    <article className="card group flex h-full flex-col overflow-hidden transition-colors duration-300 hover:border-gold/70">
      <div className="relative aspect-[8/5] overflow-hidden">{r.image_url ? <Image src={r.image_url} alt="" fill sizes="(min-width: 1024px) 24rem, 80vw" className="object-cover transition-transform duration-700 ease-soft group-hover:scale-[1.04]" /> : <RecipeArt slug={r.slug} />}</div>
      <div className="flex-1 p-4 sm:p-6"><p className="flex items-center gap-2 text-sm font-semibold text-honey"><Clock aria-hidden size={15} />{r.minutes} min, {r.kind.toLowerCase()}</p>
        <h3 className="display mt-1.5 text-lg sm:mt-2 sm:text-xl leading-snug"><Link href={`/recipes/${r.slug}`} className="decoration-gold decoration-2 underline-offset-4 hover:underline">{r.title}</Link></h3><p className="mt-1.5 text-[0.95rem] text-muted sm:mt-2 sm:text-base">{r.summary}</p></div>
    </article>
  );
}
