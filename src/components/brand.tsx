/** The official logo. Green with the gold sun on light backgrounds, all gold on dark ones. Always a true circle: set its size, never one side. */
export const Logo = ({ gold, className }: { gold?: boolean; className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- a small vector file, nothing to resize
  <img src={gold ? "/logo-gold.svg" : "/logo-color.svg"} alt="MIDNATURE" width={360} height={360} className={`aspect-square shrink-0 object-contain ${className}`} />
);
