/** The brand's own faint line drawings. Purely decoration: hidden from screen readers and never in the way of a tap. */
export const Drawing = ({ name, className = "" }: { name: "lotus" | "village" | "grass"; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- already the right size, and see-through
  <img src={`/art/${name}.webp`} alt="" aria-hidden="true" loading="lazy" decoding="async" className={`pointer-events-none absolute object-cover object-bottom select-none ${className}`} />
);
