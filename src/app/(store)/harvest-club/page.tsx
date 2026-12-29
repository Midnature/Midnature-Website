import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { AddItems } from "@/components/add-items";
import { ClubCard } from "@/components/club-card";
import { HEADLINE, SUBHEAD, privileges } from "@/components/club-parts";
import { Comb, Sprig } from "@/components/decor";
import { Drawing } from "@/components/drawing";
import Link from "@/components/link";
import { ProductCard } from "@/components/product-card";
import { getClubProducts, getProducts, getStore } from "@/lib/catalog";
import { getClub, getSelection, yearly } from "@/lib/club";
import { memberPrice } from "@/lib/club-price";
import { date, rupees } from "@/lib/format";
import { Crumbs, pageMeta } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const c = await getClub();
  return pageMeta({ title: "Harvest Club: Honey Membership", description: c ? `Join the MIDNATURE Harvest Club for ${rupees(c.price_paise)} a ${yearly(c)}: ${c.percent_off}% off our honey, early access to new harvests and a card of your own. Paid once, never renewed by itself.` : "The MIDNATURE honey membership.", path: "/harvest-club" });
}

export default async function HarvestClub() {
  const [c, { settings }, own, all, pick] = await Promise.all([getClub(), getStore(), getClubProducts(), getProducts(), getSelection()]);
  if (!c) notFound();
  const everyone = [...all, ...own];
  const chosen = (pick?.items ?? []).flatMap((i) => { const p = everyone.find((x) => x.variants.some((v) => v.id === i.variant_id)), v = p?.variants.find((x) => x.id === i.variant_id); return p && v ? [{ p, v, n: i.quantity }] : []; });
  const jar = all.filter((p) => p.club_discount && p.status !== "coming_soon" && !p.contents.length).slice(0, 4).map((p) => ({ p, v: p.variants.find((v) => /250/.test(v.label)) ?? p.variants[0] }));
  const steps = [
    ["Tell us your name and birthday month", "Sign in or make an account, so the membership is yours alone."],
    [`Pay ${rupees(c.price_paise)} once`, "Through Razorpay, by UPI, card or net banking. Your membership starts as soon as the payment is confirmed."],
    ["Shop while signed in", "Your price comes off by itself. There is no code to remember."],
  ];
  const faq = [
    ["Will you charge me again next year?", `No. We never take a payment by ourselves. From 60 days before your ${yearly(c)} ends you can choose to renew, and the new ${yearly(c)} starts when the old one finishes.`],
    ["Can I use a discount code as well?", "One or the other. If you enter a code, checkout uses whichever saves you more."],
    ["What does the member price apply to?", `Our honeys, honey combos and The Big Basket. It is ${c.percent_off}% off the full price (MRP). Combos already cost less than their MRP, so you pay whichever price is lower. Ghee and pantry products aren't included.`],
    ["Is the Monthly Honey Box a subscription?", "No. You choose the jars and how often you'd like them, we remind you, and you buy each box yourself. Nothing is ordered or charged unless you do it."],
    ...(settings.cod_enabled ? [["How does cash on delivery work?", "Check out while signed in to your member account, with your email address confirmed, and choose Cash on delivery."]] : []),
  ];
  return (
    <>
      <Crumbs trail={[["Harvest Club", "/harvest-club"]]} />
      <section className="forest relative overflow-hidden text-white">
        <Comb id="club-hero" />
        <Sprig className="-bottom-12 left-[44%] hidden h-[82%] text-gold/30 lg:block" /><Sprig className="top-32 -right-14 h-56 -scale-x-100 text-gold/25 sm:h-80 lg:hidden" />
        <div className="wrap relative grid items-center gap-12 pt-12 pb-16 sm:pt-20 sm:pb-24 lg:grid-cols-[1.2fr_1fr] lg:gap-20 lg:pt-28 lg:pb-32">
          <div>
            <p className="font-serif text-xl text-gold-light italic sm:text-2xl">MIDNATURE Harvest Club</p>
            <h1 className="mt-3 max-w-[17ch] font-serif text-[2.2rem] leading-[1.1] font-bold tracking-tight sm:text-[3.4rem] lg:text-[4rem]">{HEADLINE}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85">{SUBHEAD}</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-5">
              <Link href="/harvest-club/join" className="pill-gold px-9! text-base!">Join the Club<ArrowRight aria-hidden size={18} /></Link>
              <p><span className="font-serif text-5xl font-bold">{rupees(c.price_paise)}</span><span className="text-lg text-white/85"> / {yearly(c)}</span></p>
            </div>
            <p className="mt-5 text-sm text-white/80">Already a member? <Link href="/account/club" className="underline decoration-gold underline-offset-4 hover:text-gold-light">Open your card</Link></p>
          </div>
          <div className="relative mx-auto w-full max-w-[27rem] pb-8 lg:mr-0">
            <div aria-hidden="true" className="absolute inset-x-6 top-6 aspect-[1.586] rotate-[7deg] rounded-3xl bg-gold/85" />
            <ClubCard name="Your name here" number="MNHC-••••-••••" until="A year from joining" className="relative rotate-[-4deg]" />
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-cream py-14 sm:py-20 lg:py-28">
        <Drawing name="lotus" className="inset-x-0 bottom-0 h-28 w-full opacity-[0.16] sm:h-52 lg:h-72" />
        <div className="wrap relative grid gap-10 lg:grid-cols-[1fr_1.7fr] lg:gap-20">
          <div className="lg:sticky lg:top-36 lg:self-start"><h2 className="h-section">What members enjoy</h2><p className="mt-4 text-lg leading-relaxed text-muted">For people who come back for the honey, not for a one-time deal.</p></div>
          <ul>{privileges(c).map((p) => <li key={p.t} className="grid grid-cols-[auto_1fr] gap-x-5 border-t border-gold/50 py-6 last:border-b sm:grid-cols-[auto_1fr_1.25fr] sm:gap-x-8 sm:py-7"><p.icon aria-hidden size={26} strokeWidth={1.6} className="mt-0.5 text-honey" /><h3 className="display text-xl leading-snug">{p.t}</h3><p className="text-muted max-sm:col-start-2 max-sm:mt-1.5">{p.d}</p></li>)}</ul>
        </div>
      </section>

      {jar.length > 0 && (
        <section className="bg-white py-14 sm:py-20 lg:py-24">
          <div className="wrap grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div><h2 className="h-section">Is it worth it for you?</h2><p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">At {c.percent_off}% off, the {rupees(c.price_paise)} comes back once you&apos;ve bought about {rupees(Math.ceil(c.price_paise / (c.percent_off / 100) / 10000) * 10000)} of honey in a {yearly(c)}. If you buy less than that, join for the early access, cash on delivery and the rest, or simply shop as you do now.</p></div>
            <table className="w-full"><caption className="sr-only">Prices for members</caption><thead className="text-left text-sm text-muted"><tr><th className="pb-3 font-medium">Jar</th><th className="pb-3 text-right font-medium">Price</th><th className="pb-3 text-right font-medium">Members</th></tr></thead>
              <tbody>{jar.map(({ p, v }) => <tr key={p.id} className="border-t border-line"><th scope="row" className="py-3.5 pr-3 text-left"><Link href={`/products/${p.slug}`} className="font-semibold hover:underline">{p.name}</Link><span className="block text-sm font-normal text-muted">{v.label}</span></th><td className="py-3.5 text-right tabular-nums">{rupees(v.price_paise)}</td><td className="py-3.5 pl-3 text-right font-serif text-xl font-bold tabular-nums text-good">{rupees(memberPrice(v, c.percent_off))}</td></tr>)}</tbody></table>
          </div>
        </section>
      )}

      {pick && chosen.length > 0 && (
        <section className="relative overflow-hidden bg-sand py-14 sm:py-20 lg:py-24">
          <div className="wrap grid items-center gap-8 lg:grid-cols-2 lg:gap-20">
            <div><h2 className="h-section">{pick.title}</h2><p className="mt-2 font-serif text-lg text-honey italic">The selection for {new Date(pick.month).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</p>{pick.note && <p className="mt-4 max-w-xl leading-relaxed whitespace-pre-line text-muted">{pick.note}</p>}<AddItems items={chosen.map((x) => ({ variant_id: x.v.id, quantity: x.n }))} className="pill-green mt-7" ready={chosen.every((x) => x.v.available >= x.n)}>Add the selection to my cart</AddItems></div>
            <ul className="grid gap-3">{chosen.map(({ p, v, n }) => <li key={v.id} className="flex items-center gap-4 rounded-2xl bg-white p-3"><span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-sand">{p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="80px" className="object-cover" />}</span><span><Link href={`/products/${p.slug}`} className="display text-lg hover:underline">{p.name}</Link><span className="block text-sm text-muted">{n > 1 && `${n} × `}{v.label}</span></span></li>)}</ul>
          </div>
        </section>
      )}

      {own.length > 0 && (
        <section className="bg-white py-14 sm:py-20 lg:py-24"><div className="wrap"><h2 className="h-section">Only for members</h2><p className="mt-3 text-lg text-muted">Sign in with your member account to buy these.</p>
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">{own.map((p) => <li key={p.id}><ProductCard product={p} />{p.members_until && !p.club_only && <p className="mt-2 text-sm text-muted">Reaches the shop on {date(p.members_until)}</p>}</li>)}</ul></div></section>
      )}

      <section className="relative overflow-hidden bg-cream py-14 sm:py-20 lg:py-28">
        <div className="wrap grid gap-14 lg:grid-cols-2 lg:gap-20">
          <div><h2 className="h-section">How to join</h2><ol className="mt-8 space-y-7">{steps.map(([t, d], i) => <li key={t} className="flex gap-5"><span className="w-7 shrink-0 font-serif text-4xl leading-none font-bold text-gold">{i + 1}</span><div><h3 className="display text-xl">{t}</h3><p className="mt-1.5 text-muted">{d}</p></div></li>)}</ol></div>
          <div><h2 className="h-section">Good to know</h2><div className="mt-6 divide-y divide-line border-y border-line">{faq.map(([q, a]) => <details key={q} className="group py-4"><summary className="flex items-center justify-between gap-4 font-semibold marker:content-none">{q}<span aria-hidden="true" className="text-2xl leading-none text-honey transition-transform group-open:rotate-45">+</span></summary><p className="mt-3 max-w-prose leading-relaxed text-muted">{a}</p></details>)}</div></div>
        </div>
      </section>

      <section className="forest relative overflow-hidden py-14 text-center text-white sm:py-20"><Comb id="club-end" /><div className="wrap relative"><h2 className="font-serif text-3xl font-bold sm:text-4xl">{rupees(c.price_paise)} for a sweeter {yearly(c)}</h2><Link href="/harvest-club/join" className="pill-gold mt-7 px-9!">Join the Club</Link></div></section>
    </>
  );
}
