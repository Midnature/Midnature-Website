"use client";
import { AnimatePresence, MotionConfig } from "framer-motion";
import * as m from "framer-motion/m";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { useEffect, useRef, useState } from "react";
import { FlyingBee } from "./decor";

/* Every banner opens the full catalogue. `phone` is the part of the picture kept in view on a small screen. */
const HREF = "/shop";
const SLIDES = [
  { img: "/images/field.jpg", focus: "[--at:62%_50%] phone:[--at:70%_35%]", dark: false, kicker: "Pure nature, real harvest", title: <>Pure honey <em className="font-normal text-honey">has a</em> new home</>, text: "Harvested from quiet mountain valleys and wild forests, for your family’s table.", cta: "Explore the harvest" },
  { img: "/images/pour.jpg", focus: "[--at:78%_50%] phone:[--at:84%_50%]", dark: true, kicker: "Raw and unheated", title: <>Slow honey, <em className="font-normal text-gold-light">poured</em> slowly</>, text: "Thick, fragrant and left as the bees made it. One valley, one bloom, one jar.", cta: "Shop all jars" },
  { img: "/images/jarfield.jpg", focus: "[--at:74%_50%] phone:[--at:76%_60%]", dark: false, kicker: "Honey combos", title: <>Two harvests, <em className="font-normal text-honey">one</em> table</>, text: "Taste a forest beside a valley. Pairs that show how much a place changes the honey.", cta: "Shop jars and pairs" },
];

export function Hero() {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const [moved, setMoved] = useState(false); // the first banner's words are there at once, not after the scripts have loaded
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!playing || held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!document.hidden) { setMoved(true); setAt((n) => (n + 1) % SLIDES.length); } }, 7500);
    return () => clearInterval(t);
  }, [playing, held, at]);
  /** Choosing a banner also stops them moving on by themselves. */
  const choose = (n: number) => { setPlaying(false); setMoved(true); setAt((n + SLIDES.length) % SLIDES.length); };
  const s = SLIDES[at];
  return (
    <MotionConfig reducedMotion="user">
      <section aria-roledescription="carousel" aria-label="Highlights" className="relative isolate h-[min(82svh,46rem)] min-h-[34rem] touch-pan-y overflow-hidden bg-brand phone:h-[50svh] phone:min-h-[21.5rem]"
        onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
        onTouchStart={(e) => { from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          const a = from.current, b = e.changedTouches[0]; from.current = null;
          if (!a || Math.abs(b.clientX - a.x) < 45 || Math.abs(b.clientX - a.x) < Math.abs(b.clientY - a.y) * 1.3) return;
          e.preventDefault(); // a swipe, not a tap on the banner
          choose(at + (b.clientX < a.x ? 1 : -1));
        }}>
        <AnimatePresence initial={false}>
          <m.div key={at} className="absolute inset-0 -z-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }}>
            <Image src={s.img} alt="" fill preload={at === 0} sizes="100vw" quality={75} draggable={false} className={`slow-zoom object-cover object-(--at) select-none ${s.focus}`} />
            {/* keeps the words readable over the picture at every width */}
            <div className={`absolute inset-0 ${s.dark ? "bg-linear-to-r from-brand-dark/85 via-brand-dark/45 to-transparent phone:from-brand-dark/90 phone:via-brand-dark/65 phone:to-brand-dark/20" : "bg-linear-to-r from-cream/85 via-cream/30 via-45% to-transparent to-70% phone:from-cream/95 phone:via-cream/75 phone:via-55% phone:to-cream/10 phone:to-100%"}`} />
          </m.div>
        </AnimatePresence>
        {at === 0 && <>
          <FlyingBee className="top-[12%] right-[8%] hidden md:block" box={[380, 150]} path="M10 130C80 160 130 60 210 78S300 110 330 20" delay={4} />
          <FlyingBee className="right-[4%] bottom-[14%] phone:hidden" box={[240, 80]} path="M10 50C60 10 100 90 150 40S210 20 225 30" size={32} delay={9} />
        </>}
        {/* The whole banner is the link. Keyboards and screen readers get the button below instead, so it isn't read twice. */}
        <Link href={HREF} tabIndex={-1} aria-hidden="true" draggable={false} className="absolute inset-0" />
        <div className="wrap pointer-events-none relative flex h-full flex-col justify-center phone:pb-7">
          <m.div key={`t${at}`} aria-live={playing && !held ? "off" : "polite"} className="max-w-2xl phone:max-w-md" initial={moved && { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 0.8, 0.3, 1] }}>
            <p className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-[0.78rem] font-semibold tracking-[0.12em] uppercase phone:gap-2 phone:px-3 phone:py-1 phone:text-[0.68rem] ${s.dark ? "border-gold/40 bg-brand/50 text-gold-light" : "border-brand/20 bg-white/50 text-brand"}`}><span className="size-1.5 rounded-full bg-gold" />{s.kicker}</p>
            <h1 className={`display mt-5 text-[2.6rem] leading-[1.08] sm:text-6xl lg:text-[4.4rem] phone:mt-3 phone:max-w-[18rem] phone:text-[1.85rem] phone:leading-[1.12] ${s.dark ? "text-white!" : ""}`}>{s.title}</h1>
            <p className={`mt-5 max-w-lg text-lg leading-relaxed phone:mt-2.5 phone:max-w-[19rem] phone:text-[0.95rem] phone:leading-snug ${s.dark ? "text-white/85" : "text-ink"}`}>{s.text}</p>
            <Link href={HREF} className={`pointer-events-auto mt-8 phone:mt-4 phone:min-h-11 phone:px-5 phone:py-2 ${s.dark ? "pill-gold" : "pill-green"}`}>{s.cta}<ArrowRight aria-hidden size={18} className={s.dark ? "" : "text-gold"} /></Link>
          </m.div>
        </div>
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 phone:bottom-1">
          {SLIDES.map((x, i) => (
            <button key={x.img} onClick={() => choose(i)} aria-label={`Show banner ${i + 1} of ${SLIDES.length}`} aria-current={i === at ? "true" : undefined} className="group grid h-8 min-w-8 place-items-center">
              <span className={`block h-1.5 rounded-full border transition-[width,background-color] duration-300 ${i === at ? "w-4.5 border-gold bg-gold" : `w-1.5 ${s.dark ? "border-white/70 bg-white/50" : "border-brand/50 bg-white/80"} group-hover:bg-gold-light`}`} />
            </button>
          ))}
        </div>
      </section>
    </MotionConfig>
  );
}
