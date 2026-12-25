"use client";
import { MotionConfig } from "framer-motion";
import * as m from "framer-motion/m";
import type { ReactNode } from "react";

/** A quiet fade on headings and rows as they come into view, once. Off for people who ask for less motion. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <MotionConfig reducedMotion="user">
      <m.div className={className} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -60px" }} transition={{ duration: 0.6, delay, ease: [0.22, 0.8, 0.3, 1] }}>
        {children}
      </m.div>
    </MotionConfig>
  );
}
