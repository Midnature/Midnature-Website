import type { ReactNode } from "react";
import { Comb } from "./decor";

/* Gold line drawings used until a recipe has its own photo. */
const nut = (x: number, y: number, r: number) => <g key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(${r})`}><path d="M0-26C16-12 16 14 0 26-16 14-16-12 0-26Z" /><path d="M0-18V16M-6-10v18M6-10v18" opacity=".55" /></g>;
const drip = (x: number, y: number) => <path d={`M${x} ${y}c5 9 8 13 8 18a8 8 0 0 1-16 0c0-5 3-9 8-18Z`} fill="currentColor" stroke="none" />;
const ART: Record<string, ReactNode> = {
  "honey-glazed-dry-fruits": <>{[[118, 72, -30], [160, 58, 12], [204, 74, 42], [138, 104, 70], [184, 106, -18]].map(([x, y, r]) => nut(x, y, r))}<path d="M84 124h152c-4 34-34 50-76 50s-72-16-76-50Z" /><path d="M100 140c18 10 100 12 122 0" opacity=".55" />{drip(232, 34)}</>,
  "oat-pancakes-honey-drizzle": <>{[0, 1, 2, 3].map((i) => <rect key={i} x={96 - (i % 2) * 6} y={150 - i * 20} width={128 + (i % 2) * 12} height="18" rx="9" />)}<path d="M104 88c10-14 102-14 112 0" /><path d="M160 24v46M118 90c0 20 12 14 12 30s12 14 12-4 14-10 14 12 14 14 14-6 16-6 16-28" /><path d="M66 172h188" /></>,
  "iced-honey-mint-green-tea": <><path d="M112 46h96l-12 128h-72Z" /><path d="M118 78c28-10 56 10 86 0" /><rect x="130" y="88" width="24" height="24" rx="4" transform="rotate(-14 142 100)" /><rect x="162" y="98" width="24" height="24" rx="4" transform="rotate(12 174 110)" /><path d="M160 46c-8-22-28-26-40-18 8 16 24 22 40 18ZM160 46c4-22 22-30 36-24-4 18-18 26-36 24Z" /><circle cx="214" cy="54" r="22" /><path d="M214 32v44M192 54h44M199 38l30 32M229 38l-30 32" opacity=".55" /></>,
  "yogurt-wild-honey-parfait": <><path d="M108 54h104l-14 104c-2 12-74 12-76 0Z" /><path d="M112 82c30 12 66-12 96 0M116 112c28 12 60-12 88 0M120 138c24 10 54-10 80 0" /><path d="M160 54c-20-6-22-32-8-36 4 0 8 4 8 8 0-4 4-8 8-8 14 4 12 30-8 36Z" /><path d="M226 40l-34 78" />{drip(94, 30)}</>,
  "haldi-honey-milk": <><path d="M96 74h112v52a42 42 0 0 1-42 42h-28a42 42 0 0 1-42-42Z" /><path d="M208 90h12a20 20 0 0 1 0 42h-13M78 174h148" /><path d="M130 56c-8-12 8-18 0-32M156 56c-8-12 8-18 0-32M182 56c-8-12 8-18 0-32" /><path d="M114 96c24 8 50-8 76 0" opacity=".55" /></>,
  "honey-lemon-dressing": <><path d="M124 62h72v16c14 8 18 18 18 34v46c0 10-6 16-16 16h-76c-10 0-16-6-16-16v-46c0-16 4-26 18-34Z" /><rect x="118" y="40" width="84" height="22" rx="6" /><path d="M106 122c34-12 72 12 108 0" /><circle cx="244" cy="146" r="28" /><path d="M244 118v56M216 146h56M225 127l38 38M263 127l-38 38" opacity=".55" /></>,
  "honey-chilli-paneer": <><path d="M72 112h176c-6 38-40 58-88 58s-82-20-88-58Z" /><rect x="100" y="78" width="32" height="32" rx="5" transform="rotate(-10 116 94)" /><rect x="142" y="66" width="34" height="34" rx="5" transform="rotate(8 159 83)" /><rect x="186" y="78" width="32" height="32" rx="5" transform="rotate(-6 202 94)" /><path d="M132 58c10-26 38-30 62-36M194 22c6-4 10-4 14-8" />{drip(238, 48)}</>,
  "honey-ghee-toast": <><path d="M98 74c-14-28 20-42 62-42s76 14 62 42c-4 8-6 10-6 18v66c0 8-4 12-12 12h-88c-8 0-12-4-12-12V92c0-8-2-10-6-18Z" /><path d="M126 84h44l8 34h-44Z" /><path d="M190 50c-14 16 6 26-4 42s10 20 2 40" />{drip(188, 136)}</>,
};
export function RecipeArt({ slug }: { slug: string }) {
  return (
    <div className="forest absolute inset-0 grid place-items-center text-gold-light"><Comb id={`c-${slug}`} />
      <svg viewBox="50 0 230 190" className="relative h-[78%] transition-transform duration-700 ease-soft group-hover:scale-105" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ART[slug] ?? <><path d="M116 60h88v14c12 6 16 16 16 30v50c0 10-6 16-16 16h-88c-10 0-16-6-16-16v-50c0-14 4-24 16-30Z" /><rect x="110" y="38" width="100" height="22" rx="6" /><path d="M100 116c36-12 84 12 120 0" /></>}</svg>
    </div>
  );
}
