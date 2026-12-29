import { Briefcase, Camera, Mail, Phone } from "lucide-react";
import { Logo } from "@/components/brand";
import Link from "@/components/link";
import { Comb, Mandala } from "./decor";
import { Newsletter } from "./small-forms";

const COLS = [
  { title: "Explore", links: [["/collections/honey", "Our Honey"], ["/collections/combos", "Honey Combos"], ["/collections/ghee", "Ghee & Pantry"], ["/harvest-club", "Harvest Club"], ["/honey-guide", "Honey Guide"], ["/lab-reports", "Lab Reports"], ["/recipes", "Recipes"], ["/our-story", "Our Story"]] },
  { title: "Customer care", links: [["/track", "Track an order"], ["/shipping-returns", "Shipping & returns"], ["/contact?subject=Bulk%20and%20gifting", "Bulk & gifting"], ["/contact", "Contact us"], ["/privacy", "Privacy policy"], ["/terms", "Terms & conditions"]] },
];

export function StoreFooter({ email, phone, instagram }: { email: string | null; phone: string | null; instagram: string | null }) {
  const icon = "grid size-11 place-items-center rounded-full border border-gold/25 bg-white/10 transition-colors hover:bg-gold hover:text-brand-dark";
  return (
    <footer className="forest relative overflow-hidden border-t-4 border-gold text-white">
      <Comb id="comb-footer" /><Mandala className="-bottom-40 -left-40 size-96 text-gold opacity-15" />
      <div className="wrap relative grid grid-cols-2 gap-x-5 gap-y-9 py-11 sm:gap-12 sm:py-16 lg:grid-cols-[1.4fr_0.8fr_0.9fr_1.5fr]">
        <div className="max-sm:col-span-2">
          <Logo gold className="size-32 sm:size-36" />
          <p className="mt-4 max-w-sm leading-relaxed text-white/80">Raw honeys and traditional pantry staples, brought from untouched places to your dining table.</p>
          <div className="mt-5 flex gap-3">
            {instagram && <a href={instagram} className={icon} aria-label="MIDNATURE on Instagram"><Camera aria-hidden size={19} /></a>}
            {phone && <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className={icon} aria-label={`Call ${phone}`}><Phone aria-hidden size={18} /></a>}
            <a href={email ? `mailto:${email}` : "/contact"} className={icon} aria-label={email ? `Email ${email}` : "Send us a message"}><Mail aria-hidden size={19} /></a>
          </div>
        </div>
        {COLS.map((c) => <nav key={c.title} aria-label={c.title}><h2 className="text-sm font-bold tracking-[0.14em] text-gold-light uppercase">{c.title}</h2><ul className="mt-3 space-y-1 sm:mt-5 sm:space-y-3">{c.links.map(([href, name]) => <li key={href}><Link href={href} className="inline-block text-white/85 decoration-gold max-sm:py-1 underline-offset-4 hover:text-white hover:underline">{name}</Link></li>)}</ul></nav>)}
        <div className="max-sm:col-span-2">
          <h2 className="text-sm font-bold tracking-[0.14em] text-gold-light uppercase">Join the harvest list</h2>
          <p className="mt-3 text-white/85 sm:mt-5">Hear first about new harvests, small batches and launches.</p>
          <Newsletter />
          <Link href="/contact?subject=B2B%20and%20corporate%20order" className="pill mt-2 w-full border border-gold/30 bg-white/10 text-gold-light hover:bg-white/20"><Briefcase aria-hidden size={17} />B2B and corporate orders</Link>
        </div>
      </div>
      <div className="wrap relative flex flex-wrap justify-between gap-3 border-t border-white/15 py-6 text-sm text-white/75 max-sm:pb-24"><p>© {new Date().getFullYear()} MIDNATURE. All rights reserved.</p><p className="flex items-center gap-2.5"><span className="size-1.5 rounded-full bg-gold" />Crafted with integrity in India</p></div>
    </footer>
  );
}
