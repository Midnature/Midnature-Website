import type { NextConfig } from "next";

// Where pages may load things from. Anything else is blocked by the browser, even if bad content ever got into a page.
const own = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin; } catch { return ""; } })();
const data = `https://*.supabase.co ${own}`.trim(), pay = "https://*.razorpay.com";
const policy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://checkout.razorpay.com https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${data} ${pay}`,
  `media-src 'self' blob: ${data}`,
  "font-src 'self' data:",
  `connect-src 'self' data: blob: ${data} ${pay} https://cloudflareinsights.com`,
  "worker-src 'self' blob:",
  `frame-src 'self' blob: ${pay}`,
  "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  images: { loader: "custom", loaderFile: "./src/lib/image-loader.ts", deviceSizes: [480, 960, 1600], imageSizes: [] },
  async redirects() { return [{ source: "/club/:path*", destination: "/harvest-club", permanent: false }]; },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: policy },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      ...["/admin", "/account", "/order", "/api", "/auth", "/cart", "/checkout"].map((p) => ({ source: `${p}/:path*`, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
    ];
  },
};

export default nextConfig;
