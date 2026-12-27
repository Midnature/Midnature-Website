import Link from "@/components/link";

/** Online orders and offline bills sit side by side, and are never mixed. */
export const OrderTabs = ({ on }: { on: "online" | "offline" | "tests" }) => (
  <nav aria-label="Orders" className="mb-4 flex flex-wrap gap-2 text-sm">{([["online", "/admin/orders", "Online orders"], ["offline", "/admin/offline-bills", "Offline Bill Management"], ["tests", "/admin/orders?view=tests", "Test orders"]] as const).map(([k, href, n]) => <Link key={k} href={href} aria-current={on === k ? "page" : undefined} className="rounded-full border border-line bg-white px-4 py-1.5 aria-[current]:border-brand aria-[current]:bg-brand aria-[current]:text-white">{n}</Link>)}</nav>
);
