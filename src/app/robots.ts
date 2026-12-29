import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
export const dynamic = "force-dynamic";
/* Accounts, the cart and checkout say "noindex" on the page itself, which a search engine can only obey if it may read
   the page, so they aren't listed here. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: ["/admin", "/api/", "/order/", "/auth/"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
