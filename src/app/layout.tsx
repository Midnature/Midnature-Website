import type { Metadata } from "next";
import { siteUrl } from "@/lib/env";
import "./globals.css";

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(siteUrl()),
  title: { default: "MIDNATURE | Honey and ghee", template: "%s | MIDNATURE" },
  description: "Honey and ghee from MIDNATURE, delivered across India.",
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml", sizes: "any" } }, // a plain file, so it never wakes the Worker
  openGraph: { siteName: "MIDNATURE", locale: "en_IN", type: "website" },
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
