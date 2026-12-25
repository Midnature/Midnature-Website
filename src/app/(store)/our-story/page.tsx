import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Mandala } from "@/components/decor";

export const metadata: Metadata = { title: "Our story", description: "Why MIDNATURE exists, and how our honey gets from the forest to your table.", alternates: { canonical: "/our-story" } };

export default function OurStory() {
  return (
    <>
      <div className="relative isolate flex min-h-[60svh] phone:min-h-[45svh] items-end overflow-hidden"><Image src="/images/jarfield.jpg" alt="Three MIDNATURE honey jars on a wooden table in front of a golden field at sunrise" fill preload sizes="100vw" className="-z-20 object-cover object-[70%_50%]" /><div className="absolute inset-0 -z-10 bg-linear-to-t from-brand-dark/85 via-brand-dark/20 to-transparent" />
        <div className="wrap py-9 sm:py-14 text-white"><h1 className="max-w-3xl font-serif text-3xl leading-tight font-bold sm:text-6xl">Honey should taste of somewhere</h1></div></div>
      <div className="relative overflow-hidden bg-white py-11 sm:py-16 lg:py-24"><Mandala className="-top-24 -right-32 w-96 text-gold/25" />
        <div className="wrap relative grid gap-8 sm:gap-14 lg:grid-cols-[1fr_1.2fr]">
          <p className="font-serif text-2xl leading-relaxed text-brand lg:text-3xl">A bee visits flowers within a few kilometres of its hive. Whatever grows there, that season, is what ends up in the comb.</p>
          <div className="prose-x text-lg">
            <p>That is why acacia honey from a Kashmir valley pours pale and floral, and forest honey from the Sundarbans comes out dark with a savoury edge. Blend them and heat them, and both disappear into the same sweet syrup.</p>
            <p>MIDNATURE keeps them apart. One place, one season, one jar, left raw so the flavour you taste is the flavour the bees made.</p>
            <h2>The people who gather it</h2><p>We work with traditional collectors who know when a comb is ready and how much to leave. The honey that stays behind is the colony&apos;s food for the lean months.</p>
            <h2>Something to plant</h2><p>Every jar comes with a flower seed: marigold, sunflower or tulsi. It is a small thing. Enough balconies and backyards, and it becomes a corridor bees can use.</p>
            <h2>What comes next</h2><p>The same patience suits a kitchen. Hand-churned bilona ghee, wood-pressed oil and jaggery are on their way. <Link href="/collections/ghee">Ask to be told when they arrive.</Link></p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2">{[["forest-gathering", "Someone lifting honeycomb from a tree in a sunlit forest"], ["mangrove-mist", "Mangroves reflected in still water on a misty morning"]].map(([k, alt]) => <div key={k} className="relative aspect-[6/5]"><Image src={`/images/${k}.jpg`} alt={alt} fill sizes="(min-width: 640px) 50vw, 50vw" className="object-cover" /></div>)}</div>
      <div className="forest border-t-4 border-gold py-12 text-center sm:py-16"><p className="font-serif text-3xl font-bold text-white">Start with one jar</p><Link href="/collections/honey" className="pill-gold mt-6">Explore the honeys</Link></div>
    </>
  );
}
