import type { Answer } from "@/lib/shop-words";

/** Questions that open to their answers. The answers are in the page from the start. */
export const Answers = ({ list }: { list: Answer[] }) => (
  <div className="divide-y divide-line border-y border-line">{list.map(([q, a]) => <details key={q} className="group py-4"><summary className="flex items-center justify-between gap-4 marker:content-none"><h3 className="font-semibold">{q}</h3><span aria-hidden="true" className="text-2xl leading-none text-honey transition-transform group-open:rotate-45">+</span></summary><p className="mt-3 max-w-prose leading-relaxed text-muted">{a}</p></details>)}</div>
);
