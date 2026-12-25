"use client";
import { LazyMotion } from "framer-motion";
import type { ReactNode } from "react";

const features = () => import("@/lib/motion-features").then((x) => x.default);
/** The moving parts are fetched after the page can already be read and used. */
export const Motion = ({ children }: { children: ReactNode }) => <LazyMotion features={features}>{children}</LazyMotion>;
