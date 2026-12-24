import { projectUrl } from "@/lib/project-url";

function required(name: string, value: string | undefined) {
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local (or add it in Cloudflare) and fill it in.`);
  return value;
}

// NEXT_PUBLIC_ values must be read by their full name so Next.js can inline them in the browser.
export const supabaseUrl = () => projectUrl(required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL));
export const supabaseKey = () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
/** Set SITE_URL once you have a domain. Until then the Worker fills in the address it was opened on. */
export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
