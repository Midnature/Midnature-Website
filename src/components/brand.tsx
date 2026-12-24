/** The drop, on its own. */
export const Drop = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 32" className={className} aria-hidden="true"><path d="M12 1.5C15.6 8 21 13.8 21 20.4A9 9 0 0 1 3 20.4C3 13.8 8.4 8 12 1.5Z" fill="currentColor" /><path d="M8 20.5a4.2 4.2 0 0 0 3.6 4.4" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" /></svg>
);

export function Logo({ light, small }: { light?: boolean; small?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 min-[23rem]:gap-2 sm:gap-3">
      <span className={`grid place-items-center rounded-full bg-brand text-gold ring-1 ring-gold/50 ${small ? "size-10" : "size-8 min-[23rem]:size-9 sm:size-12"}`}><Drop className="h-[46%]" /></span>
      <span className="leading-none">
        <span className={`font-serif font-bold tracking-[0.05em] ${small ? "text-2xl" : "text-[1.1rem] min-[23rem]:text-[1.35rem] sm:text-[1.9rem]"}`}><span className={light ? "text-white" : "text-brand"}>MID</span><span className="text-gold">NATURE</span></span>
        {!small && <span className="mt-1 hidden text-[0.62rem] font-medium tracking-[0.24em] text-moss uppercase sm:block">Farm fresh, lab pure</span>}
      </span>
    </span>
  );
}
