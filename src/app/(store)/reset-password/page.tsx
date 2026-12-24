import type { Metadata } from "next";
import { resetPassword } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };
export default async function Reset() {
  await requireUser("/reset-password");
  return (
    <AuthCard title="Choose a new password">
      <ActionForm action={resetPassword}><Field label="New password" hint="At least 8 characters"><input className="field" name="password" type="password" required minLength={8} autoComplete="new-password" /></Field><Submit className="pill-green w-full">Save password</Submit></ActionForm>
    </AuthCard>
  );
}
