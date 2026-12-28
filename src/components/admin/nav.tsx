"use client";
import { BarChart3, BellRing, Boxes, Clapperboard, ChefHat, DatabaseBackup, ClipboardList, FileText, FlaskConical, FolderTree, Headset, LayoutDashboard, LogOut, Mail, Megaphone, Menu, Package, Printer, Receipt, ReceiptText, Repeat, ScrollText, Settings, Star, Store, TicketPercent, Users, X } from "lucide-react";
import { Logo } from "@/components/brand";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/auth/actions";

const GROUPS = [
  { name: "Sell", links: [["/admin", "Dashboard", LayoutDashboard], ["/admin/orders", "Orders", ClipboardList], ["/admin/offline-bills", "Offline Bill Management", ReceiptText], ["/admin/customers", "Customers", Users], ["/admin/club", "Harvest Club", Repeat], ["/admin/support", "Chat support", Headset], ["/admin/enquiries", "Enquiries", Mail], ["/admin/notify", "Notify Me subscribers", BellRing], ["/admin/reviews", "Reviews", Star], ["/admin/videos", "UGC videos", Clapperboard]] },
  { name: "Products", links: [["/admin/products", "Products", Package], ["/admin/categories", "Categories", FolderTree], ["/admin/inventory", "Inventory", Boxes]] },
  { name: "Money", links: [["/admin/invoices", "Invoices", FileText], ["/admin/expenses", "Expenses", Receipt], ["/admin/reports", "Reports", BarChart3], ["/admin/print", "Printing centre", Printer]] },
  { name: "Promote", links: [["/admin/coupons", "Coupons", TicketPercent], ["/admin/announcements", "Announcements", Megaphone], ["/admin/recipes", "Recipes", ChefHat], ["/admin/lab-reports", "Lab reports", FlaskConical]] },
  { name: "Set up", links: [["/admin/settings", "Settings and GST", Settings], ["/admin/backups", "Backup & Recovery", DatabaseBackup], ["/admin/activity", "Activity log", ScrollText]] },
] as const;

export function AdminNav({ email, badges }: { email: string; badges: Record<string, number> }) {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  return (
    <div className="forest z-30 text-white max-lg:sticky max-lg:top-0 lg:min-h-screen lg:border-r-4 lg:border-gold">
      <div className="flex h-18 items-center justify-between px-5 lg:h-28"><Link href="/admin"><Logo gold className="size-15 lg:size-22" /><span className="sr-only"> admin</span></Link>
        <button className="p-2 lg:hidden" aria-expanded={open} onClick={() => setOpenAt(open ? null : path)}>{open ? <X aria-hidden /> : <Menu aria-hidden />}<span className="sr-only">Menu</span></button></div>
      <nav aria-label="Admin" className={`${open ? "block" : "hidden"} max-h-[calc(100vh-4rem)] overflow-y-auto px-3 pb-6 [scrollbar-color:var(--color-moss)_transparent] [scrollbar-width:thin] lg:sticky lg:top-0 lg:block lg:max-h-screen`}>
        {GROUPS.map((g) => (
          <div key={g.name} className="mt-4 first:mt-0"><p className="px-3 pb-1 text-xs font-semibold text-gold-light">{g.name}</p>
            {g.links.map(([href, name, Icon]) => { const on = href === "/admin" ? path === href : path.startsWith(href); return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10 aria-[current]:bg-gold aria-[current]:font-semibold aria-[current]:text-brand-dark"><Icon aria-hidden size={17} /><span className="flex-1">{name}</span>{badges[href] > 0 && <span className={`rounded-full px-2 text-xs leading-5 font-bold ${on ? "bg-brand-dark text-gold-light" : "bg-gold text-brand-dark"}`}>{badges[href]}</span>}</Link>); })}
          </div>
        ))}
        <div className="mt-6 border-t border-white/15 pt-4 text-sm"><p className="truncate px-3 pb-2 text-white/70" title={email}>{email}</p><Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/10"><Store aria-hidden size={17} />View shop</Link><form action={logout}><button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/10"><LogOut aria-hidden size={17} />Sign out</button></form></div>
      </nav>
    </div>
  );
}
