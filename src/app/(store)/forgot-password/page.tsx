import type { Metadata } from "next";
import { forgot } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };
export default function Forgot() {
  return (
    <AuthCard title="Reset your password">
      <ActionForm action={forgot}><Field label="Email" hint="We'll send a link. Open it in this browser."><input className="field" name="email" type="email" required autoComplete="email" /></Field><Submit className="pill-green w-full">Send link</Submit></ActionForm>
    </AuthCard>
  );
}
