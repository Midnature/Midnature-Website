import type { ReactNode } from "react";
import { Hexes, Sprig } from "./decor";

export const AuthCard = ({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) => (
  <div className="relative overflow-hidden px-4 py-14 lg:py-20">
    <Sprig className="top-10 left-[6%] hidden w-56 text-brand/10 lg:block" /><Hexes className="right-[7%] bottom-10 hidden w-48 lg:block" />
    <div className={`card relative mx-auto border-t-4 border-t-gold p-7 sm:p-10 ${wide ? "max-w-2xl" : "max-w-md"}`}><h1 className="display mb-6 text-3xl">{title}</h1>{children}</div>
  </div>
);
