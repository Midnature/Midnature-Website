"use client";
import { AnimatePresence } from "framer-motion";
import * as m from "framer-motion/m";
import { Menu, ShoppingBag, User, X } from "lucide-react";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand";
import { cartActions, useCart } from "@/lib/cart";

const LINKS = [["/", "Home"], ["/collections/honey", "Our Honey"], ["/collections/ghee", "Ghee & Pantry"], ["/harvest-club", "Harvest Club"], ["/lab-reports", "Lab Reports"], ["/our-story", "Our Story"]];
const MORE = [["/shop", "Shop everything"], ["/collections/combos", "Honey Combos"], ["/recipes", "Recipes"], ["/track", "Track an order"], ["/contact", "Contact us"]];

export function StoreHeader() {
  const count = useCart().items.reduce((n, i) => n + i.quantity, 0);
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(path);
  if (shown !== path) { setShown(path); setOpen(false); } // another page, by a link or by Back: the menu is closed there
  const at = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <header onClick={(e) => { if ((e.target as Element).closest("a")) setOpen(false); }} className="sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur-md">
      <div className="wrap flex h-18 items-center justify-between gap-2 sm:h-24 sm:gap-4">
        <button className="-ml-2 p-2 lg:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden /> : <Menu aria-hidden />}<span className="sr-only">{open ? "Close menu" : "Open menu"}</span></button>
        <Link href="/" className="max-lg:absolute max-lg:left-1/2 max-lg:-translate-x-1/2"><Logo className="size-16 sm:size-20" /><span className="sr-only">, home</span></Link>
        <nav aria-label="Main" className="hidden gap-4 text-[0.9rem] whitespace-nowrap lg:flex xl:gap-9 xl:text-base">
          {LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={at(href) ? "page" : undefined} className="relative py-2 font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-300 hover:after:scale-x-100 aria-[current]:after:scale-x-100">{name}</Link>)}
        </nav>
        <div className="-mr-2 flex items-center sm:gap-4">
          <Link href="/account" className="rounded-full p-2 transition-colors hover:bg-gold-wash"><User aria-hidden /><span className="sr-only">Your account</span></Link>
          <button className="relative rounded-full p-2 transition-colors hover:bg-gold-wash" onClick={() => cartActions.open(true)}><ShoppingBag aria-hidden /><span className="sr-only">Open cart, {count} items</span>
            <m.span key={count} initial={{ scale: 0.6 }} animate={{ scale: 1 }} aria-hidden="true" className="absolute -top-0.5 right-0 min-w-5 rounded-full bg-brand px-1 text-center text-xs leading-5 font-bold text-gold-light">{count}</m.span>
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <m.nav id="menu" aria-label="Mobile" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.3 }} className="absolute inset-x-0 top-full overflow-hidden border-b border-gold/40 bg-cream shadow-xl lg:hidden">
            <div className="wrap max-h-[75svh] overflow-y-auto py-4">
              {LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={at(href) ? "page" : undefined} className="display block border-b border-line py-3.5 text-xl aria-[current]:text-honey!">{name}</Link>)}
              <div className="grid grid-cols-2 gap-x-4 pt-4">{MORE.map(([href, name]) => <Link key={href} href={href} className="py-2 text-muted">{name}</Link>)}</div>
            </div>
          </m.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
