import { Mandala } from "@/components/decor";

/** The membership card. Sized by its box, so it looks the same on a phone and on a poster-wide screen. */
export function ClubCard({ name, number, until, dim, className = "" }: { name: string; number: string; until: string; dim?: string; className?: string }) {
  return (
    <div className={`@container w-full max-w-[27rem] ${className}`}>
      <div className="forest relative isolate flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[4.5cqw] p-[6.5cqw] text-white shadow-[0_30px_60px_-28px_rgba(10,35,28,0.9)] ring-1 ring-gold/60 ring-inset">
        <Mandala className="-right-[22%] -bottom-[46%] -z-10 w-[78%] text-gold/45" />
        <svg viewBox="0 0 120 104" aria-hidden="true" className="absolute top-[7%] right-[6%] -z-10 w-[19%]" fill="none" stroke="#c49a45" strokeWidth="2"><path d="M40 4 60 15v23L40 49 20 38V15Z" fill="#c49a45" /><path d="M80 4l20 11v23L80 49 60 38V15ZM60 38l20 11v23L60 83 40 72V49Z" /></svg>
        <div><p className="font-serif text-[6.6cqw] leading-none font-bold tracking-wide">MID<span className="text-gold">NATURE</span></p><p className="mt-[1.6cqw] font-serif text-[4.3cqw] leading-none text-gold-light italic">Harvest Club</p></div>
        <div>
          <p className="font-serif text-[6.2cqw] leading-tight font-bold break-words">{name}</p>
          <div className="mt-[2.4cqw] flex items-end justify-between gap-4 text-[3.5cqw] leading-tight">
            <p><span className="block text-white/75">Member ID</span><span className="font-semibold tracking-[0.08em] tabular-nums">{number}</span></p>
            <p className="text-right"><span className="block text-white/75">{dim ?? "Valid until"}</span><span className="font-semibold">{until}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
