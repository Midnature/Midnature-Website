import type { Metadata } from "next";
import { siteUrl } from "@/lib/env";
import { GoingBar } from "@/components/going";
import "./globals.css";

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(siteUrl()),
  title: { default: "MIDNATURE | Raw honey online", template: "%s | MIDNATURE" },
  description: "Raw honey and honey combos from MIDNATURE, delivered across India.",
  // Plain files, so they never wake the Worker. Search engines want a square of 48 pixels or a multiple of it.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      ...[48, 96, 192].map((n) => ({ url: `/favicon-${n}.png`, type: "image/png", sizes: `${n}x${n}` })),
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  manifest: "/site.webmanifest",
  robots: { "max-image-preview": "large" }, // search results may show our pictures at full size
  openGraph: { siteName: "MIDNATURE", locale: "en_IN", type: "website" },
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className="h-full antialiased">
      <body className="flex min-h-full flex-col"><GoingBar />{children}</body>
    </html>
  );
}
