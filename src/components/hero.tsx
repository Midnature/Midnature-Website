"use client";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { useEffect, useState } from "react";
import { FlyingBee } from "./decor";

const SLIDES = [
  { img: "/images/field.jpg", focus: "62% 50%", dark: false, kicker: "Pure nature, real harvest", title: <>Pure honey <em className="font-normal text-honey">has a</em> new home</>, text: "Harvested from quiet mountain valleys and wild forests, for your family’s table.", href: "/collections/honey", cta: "Explore the harvest" },
  { img: "/images/pour.jpg", focus: "78% 50%", dark: true, kicker: "Raw and unheated", title: <>Slow honey, <em className="font-normal text-gold-light">poured</em> slowly</>, text: "Thick, fragrant and left as the bees made it. One valley, one bloom, one jar.", href: "/shop", cta: "Shop all jars" },
  { img: "/images/jarfield.jpg", focus: "74% 50%", dark: false, kicker: "Honey combos", title: <>Two harvests, <em className="font-normal text-honey">one</em> table</>, text: "Taste a forest beside a valley. Pairs that show how much a place changes the honey.", href: "/collections/combos", cta: "See the combos" },
];

export function Hero() {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!playing || held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setAt((n) => (n + 1) % SLIDES.length), 7500);
    return () => clearInterval(t);
  }, [playing, held, at]);
  const go = (d: number) => setAt((n) => (n + d + SLIDES.length) % SLIDES.length);
  const s = SLIDES[at];
  const round = `grid size-11 place-items-center rounded-full transition-colors ${s.dark ? "bg-white/15 text-white hover:bg-gold hover:text-brand-dark" : "bg-brand text-white hover:bg-gold hover:text-brand-dark"}`;
  return (
    <MotionConfig reducedMotion="user">
      <section aria-roledescription="carousel" aria-label="Highlights" className="relative isolate h-[min(82svh,46rem)] min-h-[34rem] overflow-hidden bg-brand"
        onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
        <AnimatePresence initial={false}>
          <motion.div key={at} className="absolute inset-0 -z-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.06} onDragEnd={(_, i) => { if (Math.abs(i.offset.x) > 60) go(i.offset.x < 0 ? 1 : -1); }}>
            <Image src={s.img} alt="" fill preload={at === 0} sizes="100vw" quality={75} draggable={false} className="slow-zoom object-cover select-none" style={{ objectPosition: s.focus }} />
            {/* keeps the words readable over the picture at every width */}
            <div className={`absolute inset-0 ${s.dark ? "bg-linear-to-r from-brand-dark/85 via-brand-dark/45 to-transparent" : "bg-linear-to-r from-cream/85 via-cream/30 via-45% to-transparent to-70% max-md:bg-linear-to-b max-md:from-cream/85 max-md:via-cream/50 max-md:to-transparent"}`} />
          </motion.div>
        </AnimatePresence>
        {at === 0 && <>
          <FlyingBee className="top-[12%] right-[8%] hidden md:block" box={[380, 150]} path="M10 130C80 160 130 60 210 78S300 110 330 20" delay={4} />
          <FlyingBee className="right-[4%] bottom-[14%] max-md:right-2 max-md:bottom-[24%]" box={[240, 80]} path="M10 50C60 10 100 90 150 40S210 20 225 30" size={32} delay={9} />
        </>}
        <div className="wrap flex h-full flex-col justify-start pt-12 md:justify-center md:pt-0">
          <motion.div key={`t${at}`} aria-live={playing && !held ? "off" : "polite"} className="max-w-2xl" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 0.8, 0.3, 1] }}>
            <p className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-[0.78rem] font-semibold tracking-[0.12em] uppercase ${s.dark ? "border-gold/40 bg-brand/50 text-gold-light" : "border-brand/20 bg-white/50 text-brand"}`}><span className="size-1.5 rounded-full bg-gold" />{s.kicker}</p>
            <h1 className={`display mt-5 text-[2.6rem] leading-[1.08] sm:text-6xl lg:text-[4.4rem] ${s.dark ? "text-white!" : ""}`}>{s.title}</h1>
            <p className={`mt-5 max-w-lg text-lg leading-relaxed ${s.dark ? "text-white/85" : "text-ink"}`}>{s.text}</p>
            <Link href={s.href} className={`mt-8 ${s.dark ? "pill-gold" : "pill-green"}`}>{s.cta}<ArrowRight aria-hidden size={18} className={s.dark ? "" : "text-gold"} /></Link>
          </motion.div>
        </div>
        <div className="wrap absolute inset-x-0 bottom-6 flex items-center justify-center gap-3">
          <button className={round} onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause slides" : "Play slides"}>{playing ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}</button>
          <button className={round} onClick={() => go(-1)} aria-label="Previous slide"><ChevronLeft aria-hidden size={20} /></button>
          <span className={`min-w-10 text-center text-sm font-semibold tabular-nums ${s.dark ? "text-white" : "rounded-full bg-cream/80 px-2 py-0.5 text-brand"}`}>{at + 1} / {SLIDES.length}</span>
          <button className={round} onClick={() => go(1)} aria-label="Next slide"><ChevronRight aria-hidden size={20} /></button>
        </div>
      </section>
    </MotionConfig>
  );
}
