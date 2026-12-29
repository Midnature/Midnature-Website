import { AnnouncementBar, Marquee } from "@/components/announcement-bar";
import { CartDrawer } from "@/components/cart-drawer";
import { ChatWidget } from "@/components/chat-widget";
import { Motion } from "@/components/motion";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import { getChatIntro, getStore } from "@/lib/catalog";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { rupees } from "@/lib/format";


// Always drawn from live data. worker/index.ts keeps finished public pages, and clears them when stock or the catalogue changes.
export const dynamic = "force-dynamic";

/* The parts ask for their own data, side by side with the page between them. If this waited first, every page would start
   one trip to the database late. getStore and getChatIntro still ask only once for the whole page. */
async function Top() {
  const { settings: s, announcements } = await getStore();
  const lines = [...(s.marquee as string[]), ...(s.free_shipping_over_paise ? [`Free delivery above ${rupees(s.free_shipping_over_paise)}`] : [])];
  return (
    <>
      <Marquee lines={lines} />
      {s.announcement_enabled && announcements.length > 0 && <AnnouncementBar items={announcements} background={s.announcement_background} color={s.announcement_color} />}
    </>
  );
}
async function Bottom() {
  const [{ settings: s }, chat] = await Promise.all([getStore(), getChatIntro()]);
  return (
    <>
      <StoreFooter email={s.support_email || SUPPORT_EMAIL} phone={s.support_phone} instagram={s.instagram_url} />
      <CartDrawer />
      {chat && <ChatWidget {...chat} email={s.support_email || SUPPORT_EMAIL} />}
    </>
  );
}

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <Motion>
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
      <Top />
      <StoreHeader />
      <main id="main" className="flex-1 bg-cream">{children}</main>
      <Bottom />
    </Motion>
  );
}
