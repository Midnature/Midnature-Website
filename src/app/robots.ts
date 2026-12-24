import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: ["/admin", "/account", "/club/", "/api/", "/cart", "/checkout", "/order/", "/auth/"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
