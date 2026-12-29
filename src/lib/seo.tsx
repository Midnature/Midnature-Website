import type { Metadata } from "next";
import { siteUrl } from "@/lib/env";

/** Everything a public page tells search engines and link previews about itself. The one address is always the shop's home. */
export function pageMeta({ title, description, path, image, absolute }: { title: string; description: string; path: string; image?: { url: string; alt: string } | null; absolute?: boolean }): Metadata {
  const pic = image ?? { url: "/opengraph-image.jpg", alt: "MIDNATURE logo: a gold sun, hills and fields in a circle", width: 1200, height: 630 };
  return {
    title: absolute ? { absolute: title } : title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "MIDNATURE", locale: "en_IN", type: "website", images: [pic] },
    twitter: { card: "summary_large_image", title, description, images: [pic.url] },
  };
}

/** Facts for search engines, in the form they read. */
export const Ld = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") }} />;

export const absolute = (u: string) => (u.startsWith("/") ? siteUrl() + u : u);
export const orgId = () => `${siteUrl()}/#organization`;

/** Where the page sits in the shop: Home first, this page last. */
export const Crumbs = ({ trail }: { trail: [name: string, path: string][] }) => (
  <Ld data={{ "@type": "BreadcrumbList", itemListElement: ([["Home", "/"], ...trail] as [string, string][]).map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(path) })) }} />
);
