import { ArrowRight } from "lucide-react";
import { ClubCard } from "@/components/club-card";
import { HEADLINE, SUBHEAD, privileges } from "@/components/club-parts";
import { Comb, Sprig } from "@/components/decor";
import Link from "@/components/link";
import { Reveal } from "@/components/reveal";
import { yearly, type ClubTerms } from "@/lib/club";
import { rupees } from "@/lib/format";

/** Home page. */
export function ClubSection({ club: c }: { club: ClubTerms }) {
  return (
    <section id="club" aria-labelledby="club-title" className="forest relative overflow-hidden py-14 text-white sm:py-20 lg:py-28">
      <Comb id="club-comb" />
      <Sprig className="-bottom-10 left-[43%] hidden h-[85%] text-gold/30 lg:block" /><Sprig className="top-24 -right-14 h-52 -scale-x-100 text-gold/25 sm:h-72 lg:hidden" />
      <div className="wrap relative grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
        <div>
          <p className="font-serif text-xl text-gold-light italic sm:text-2xl">MIDNATURE Harvest Club</p>
          <h2 id="club-title" className="mt-3 max-w-[17ch] font-serif text-[2rem] leading-[1.12] font-bold tracking-tight sm:text-5xl lg:text-[3.5rem]">{HEADLINE}</h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">{SUBHEAD}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link href="/harvest-club/join" className="pill-gold text-base!">Join the Club<ArrowRight aria-hidden size={18} /></Link>
            <p><span className="font-serif text-4xl font-bold">{rupees(c.price_paise)}</span><span className="text-white/85"> / {yearly(c)}</span></p>
          </div>
          <p className="mt-4 text-sm text-white/80">Paid once. It never renews by itself. <Link href="/harvest-club" className="underline decoration-gold underline-offset-4 hover:text-gold-light">See everything in it</Link></p>
        </div>
        <Reveal className="grid justify-items-center gap-9 lg:justify-items-end">
          <ClubCard name="Your name here" number="MNHC-••••-••••" until="A year from joining" className="rotate-[-3deg]" />
          <ul className="grid w-full max-w-[27rem] grid-cols-2 gap-x-6 gap-y-4">{privileges(c).filter((p) => p.key).map((p) => <li key={p.t} className="flex items-start gap-3 border-t border-gold/40 pt-3 font-semibold"><p.icon aria-hidden size={19} className="mt-0.5 shrink-0 text-gold" />{p.t}</li>)}</ul>
        </Reveal>
      </div>
    </section>
  );
}
