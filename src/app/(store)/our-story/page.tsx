import type { Metadata } from "next";
import { Crumbs, pageMeta } from "@/lib/seo";
import Image from "next/image";
import Link from "@/components/link";
import { AskMihi } from "@/components/ask-mihi";
import { Mandala } from "@/components/decor";
import { getChatIntro } from "@/lib/catalog";

export const metadata: Metadata = pageMeta({ title: "Our Story: Honey With a Sense of Place", description: "Why MIDNATURE keeps each honey apart: one place, one season, one jar. Meet the forests and flowers behind our honeys, and MIHI, who notices them.", path: "/our-story" });

const PLACES = [
  { src: "mangrove-mist", alt: "Mangroves reflected in still water on a misty morning", name: "Mangrove Gold", href: "/products/sundarban-wild-forest-honey", text: "Mangroves, with their roots in the tide.", at: "object-right", drop: "" },
  { src: "jamun-tree", alt: "A leafy jamun tree in a dry field under a blue sky", name: "Dark Nectar", href: "/products/jamun-monofloral-raw-honey", text: "A jamun tree. The bees come for its flowers, long before the fruit.", at: "object-[50%_30%]", drop: "sm:mt-10" },
  { src: "jujube-branch", alt: "Round fruit on a thorny jujube branch", name: "Ancient Gold", href: "/products/sidr-reserve-raw-honey", text: "Jujube, the thorny family that the Sidr tree belongs to.", at: "", drop: "" },
];

export default async function OurStory() {
  const chat = await getChatIntro();
  return (
    <><Crumbs trail={[["Our story", "/our-story"]]} />
      <div className="relative isolate flex min-h-[60svh] phone:min-h-[45svh] items-end overflow-hidden"><Image src="/images/jarfield.jpg" alt="Three MIDNATURE honey jars on a wooden table in front of a golden field at sunrise" fill preload sizes="100vw" className="-z-20 object-cover object-[70%_50%]" /><div className="absolute inset-0 -z-10 bg-linear-to-t from-brand-dark/85 via-brand-dark/20 to-transparent" />
        <div className="wrap py-9 sm:py-14 text-white"><h1 className="max-w-3xl font-serif text-3xl leading-tight font-bold sm:text-6xl">Honey should taste of somewhere</h1></div></div>
      <div className="relative overflow-hidden bg-white py-11 sm:py-16 lg:py-24"><Mandala className="-top-24 -right-32 w-96 text-gold/25" />
        <div className="wrap relative grid gap-8 sm:gap-14 lg:grid-cols-[1fr_1.2fr]">
          <p className="font-serif text-2xl leading-relaxed text-brand lg:text-3xl">A bee visits flowers within a few kilometres of its hive. Whatever grows there, that season, is what ends up in the comb.</p>
          <div className="prose-x text-lg">
            <p>That is why acacia honey from a Kashmir valley pours pale and floral, and forest honey from the Sundarbans comes out dark with a savoury edge. Blend them and heat them, and both disappear into the same sweet syrup.</p>
            <p>MIDNATURE keeps them apart. One place, one season, one jar, left raw so the flavour you taste is the flavour the bees made.</p>
          </div>
        </div>
      </div>
      <section aria-labelledby="begins" className="bg-cream py-11 sm:py-16 lg:py-20">
        <div className="wrap"><h2 id="begins" className="h-section">It begins with what grows there</h2>
          <ul className="mt-7 grid gap-8 sm:mt-10 sm:grid-cols-3 sm:gap-6 lg:gap-10">{PLACES.map((x) => <li key={x.src} className={x.drop}><figure><span className="relative block aspect-[4/3] overflow-hidden rounded-3xl bg-sand sm:aspect-[4/5]"><Image src={`/images/${x.src}.jpg`} alt={x.alt} fill sizes="(min-width: 640px) 33vw, 100vw" className={`object-cover ${x.at}`} /></span><figcaption className="mt-4 text-muted"><Link href={x.href} className="link font-serif text-lg font-bold text-brand">{x.name}</Link><span className="mt-1 block">{x.text}</span></figcaption></figure></li>)}</ul></div>
      </section>
      <section className="bg-white py-11 sm:py-16 lg:py-24">
        <div className="wrap space-y-12 sm:space-y-20">
          <div className="grid items-center gap-7 md:grid-cols-2 md:gap-14">
            <span className="relative block aspect-[3/2] overflow-hidden rounded-3xl bg-sand"><Image src="/images/forest-gathering.jpg" alt="Someone lifting honeycomb from a tree in a sunlit forest" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" /></span>
            <div className="prose-x text-lg"><h2>The people who gather it</h2><p>We work with traditional collectors who know when a comb is ready and how much to leave. The honey that stays behind is the colony&apos;s food for the lean months.</p></div>
          </div>
          <div className="grid items-center gap-7 md:grid-cols-[3fr_2fr] md:gap-14">
            <div className="prose-x text-lg max-md:order-2"><h2>Something to plant</h2><p>Every jar comes with a flower seed: marigold, sunflower or tulsi. It is a small thing. Enough balconies and backyards, and it becomes a corridor bees can use.</p>
              <h2>What comes next</h2><p>The same patience suits a kitchen. Hand-churned bilona ghee, wood-pressed oil and jaggery are on their way. <Link href="/collections/ghee">Ask to be told when they arrive.</Link></p></div>
            <span className="relative block aspect-[4/3] overflow-hidden rounded-3xl bg-sand md:aspect-[4/5]"><Image src="/images/white-blossom.jpg" alt="White blossom hanging among green leaves" fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" /></span>
          </div>
        </div>
      </section>
      <section aria-labelledby="mihi" className="bg-cream py-11 sm:py-16">
        <div className="wrap flex max-w-4xl! flex-col items-center gap-6 text-center sm:flex-row sm:gap-10 sm:text-left">
          <Image src="/images/mihi-face.jpg" alt="Drawing of MIHI, a girl with flowers in her hair, looking up" width={160} height={160} className="size-32 shrink-0 rounded-full border-2 border-gold/50 object-cover sm:size-40" />
          <div><h2 id="mihi" className="display text-2xl sm:text-3xl">The one who stops to look</h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">Every walk in the forest has someone who falls behind, crouched over a flower. In our story, that is MIHI. She is our little nature explorer, and the part of MIDNATURE that never stopped being curious. Her camera and notebook go where the wonders are, and she brings the stories back to you.</p>
            {chat && <AskMihi className="link mt-4 font-semibold" />}</div>
        </div>
      </section>
      <div className="forest border-t-4 border-gold py-12 text-center sm:py-16"><p className="font-serif text-3xl font-bold text-white">Start with one jar</p><Link href="/collections/honey" className="pill-gold mt-6">Explore the honeys</Link></div>
    </>
  );
}
