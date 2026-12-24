/* Line drawings from the MIDNATURE design. All decorative, so all hidden from screen readers. */
type P = { className?: string };

export const Bee = ({ className }: P) => (
  <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
    <g className="bee-wing"><ellipse cx="27" cy="13" rx="9" ry="11" fill="#fff" fillOpacity=".92" stroke="#10342a" strokeWidth="2" transform="rotate(-24 27 13)" /><ellipse cx="38" cy="12" rx="8" ry="10" fill="#fff" fillOpacity=".92" stroke="#10342a" strokeWidth="2" transform="rotate(16 38 12)" /></g>
    <clipPath id="b"><ellipse cx="32" cy="30" rx="18" ry="12" /></clipPath>
    <ellipse cx="32" cy="30" rx="18" ry="12" fill="#e0a92f" /><g clipPath="url(#b)" fill="#10342a"><path d="M21 16h5v28h-5zM31 16h5v28h-5zM41 16h4v28h-4z" /></g>
    <ellipse cx="32" cy="30" rx="18" ry="12" fill="none" stroke="#10342a" strokeWidth="2" /><circle cx="46" cy="28" r="1.8" fill="#10342a" /><path d="M48 22c2-5 5-6 8-5M50 25c3-3 6-3 9-1M14 30l-6-1" stroke="#10342a" strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);

/** A bee that follows its own dotted path. */
export function FlyingBee({ className, path, box, size = 54, delay = 0 }: P & { path: string; box: [number, number]; size?: number; delay?: number }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute ${className}`} style={{ width: box[0], height: box[1] }}>
      <svg viewBox={`0 0 ${box[0]} ${box[1]}`} className="absolute inset-0 size-full overflow-visible"><path d={path} fill="none" stroke="#c49a45" strokeWidth="2" strokeDasharray="7 8" strokeLinecap="round" opacity=".75" /></svg>
      <div className="bee absolute top-0 left-0" style={{ offsetPath: `path("${path}")`, width: size, animationDelay: `${-delay}s` }}><Bee className="w-full" /></div>
    </div>
  );
}

export const Clouds = ({ className }: P) => (
  <svg viewBox="0 0 280 130" className={`drift pointer-events-none absolute ${className}`} fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path d="M28 88a22 22 0 0 1 2-44 40 40 0 0 1 76-9 26 26 0 0 1 36 28 14 14 0 0 1 0 25Z" /><path d="M182 118a16 16 0 0 1 2-32 28 28 0 0 1 54-4 18 18 0 0 1 24 18 10 10 0 0 1-2 18Z" />
  </svg>
);

export const Sprig = ({ className }: P) => (
  <svg viewBox="0 0 220 320" className={`pointer-events-none absolute ${className}`} fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path d="M70 318C78 220 110 130 158 60" /><path d="M126 116C92 96 72 60 66 22c40 6 66 40 60 94ZM140 88c26-34 56-34 76-22-14 28-44 40-76 22ZM98 196c-34 6-58-10-72-36 30-10 62 0 72 36ZM104 180c30-22 60-18 78-4-18 22-50 26-78 4Z" /><path d="M126 116C112 84 92 52 66 22M98 196c-20-18-44-30-72-36" />
    <g fill="#c49a45" stroke="none"><circle cx="196" cy="24" r="5" /><circle cx="20" cy="112" r="4" /><circle cx="212" cy="134" r="4" /></g>
  </svg>
);

export const Hexes = ({ className }: P) => (
  <svg viewBox="0 0 170 150" className={`pointer-events-none absolute ${className}`} fill="none" strokeWidth="2" aria-hidden="true">
    <path d="M62 4 96 24v40L62 84 28 64V24Z" stroke="#c49a45" /><path d="M130 4l34 20v40l-34 20-34-20V24Z" stroke="#c49a45" opacity=".4" /><path d="M96 64l34 20v40l-34 20-34-20V84Z" stroke="#10342a" opacity=".5" /><path d="M28 64l34 20v40l-34 20-26-16" stroke="#c49a45" opacity=".25" />
  </svg>
);

const petals = (n: number, d: string) => Array.from({ length: n }, (_, i) => <path key={i} d={d} transform={`rotate(${(360 / n) * i} 200 200)`} />);
export const Mandala = ({ className }: P) => (
  <svg viewBox="0 0 400 400" className={`pointer-events-none absolute ${className}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="200" cy="200" r="196" strokeDasharray="4 8" /><circle cx="200" cy="200" r="168" /><circle cx="200" cy="200" r="78" /><circle cx="200" cy="200" r="28" />
    {petals(12, "M200 122c-26-20-26-46 0-90 26 44 26 70 0 90Z")}{petals(8, "M200 172c-13-10-13-26 0-50 13 24 13 40 0 50Z")}
  </svg>
);

export const Farm = ({ className }: P) => (
  <svg viewBox="0 0 520 130" className={`pointer-events-none absolute ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M2 118c90-14 180-4 260-4s170-14 256 6" /><path d="M66 110V48h118v62M52 50 74 26h102l22 24M84 58v44M94 58v44M148 58v44M160 58v44" /><path d="M190 114V74h130v40M182 76l72-36 80 36ZM240 48v66M258 48v66M204 84v24M290 84v24M304 84v24" /><path d="M20 116l-6-18M24 116v-24M28 116l8-18M344 114l-5-14M348 114v-20M352 114l8-15M404 112l-4-12M408 112l6-14" /><rect x="102" y="66" width="22" height="20" stroke="#c49a45" />
  </svg>
);

/** Faint honeycomb, tiled, for forest-green surfaces. */
export const Comb = ({ id }: { id: string }) => (
  <svg className="pointer-events-none absolute inset-0 size-full text-gold opacity-[0.1]" aria-hidden="true"><defs><pattern id={id} width="84" height="146" patternUnits="userSpaceOnUse"><path d="M42 0v24L0 49v48l42 25v24M42 24l42 25v48l-42 25" fill="none" stroke="currentColor" strokeWidth="1.5" /></pattern></defs><rect width="100%" height="100%" fill={`url(#${id})`} /></svg>
);
