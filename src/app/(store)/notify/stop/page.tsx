import type { Metadata } from "next";
import { stopAlert } from "../../actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Submit } from "@/components/form";
import { readStop } from "@/lib/notify";

export const metadata: Metadata = { title: "Stop alerts", robots: { index: false }, referrer: "no-referrer" };
/** A button, not just a link, because mail programs open links by themselves to check them. */
export default async function Stop({ searchParams }: { searchParams: Promise<{ a?: string }> }) {
  const { a } = await searchParams;
  return (
    <AuthCard title="Stop alerts">
      {readStop(a) ? <ActionForm action={stopAlert}><p>We&apos;ll take your email and phone number off the list for this product.</p><input type="hidden" name="a" value={a} /><Submit className="pill-green w-full">Stop alerts</Submit></ActionForm> : <p>This link isn&apos;t complete. Open it again from the email.</p>}
    </AuthCard>
  );
}
