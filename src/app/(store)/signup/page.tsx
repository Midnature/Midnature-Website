import type { Metadata } from "next";
import Link from "@/components/link";
import { signup } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";
import { safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };
export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthCard title="Create an account">
      <ActionForm action={signup}>
        <input type="hidden" name="next" value={next} />
        <Field label="Full name"><input className="field" name="full_name" required autoComplete="name" /></Field>
        <Field label="Email"><input className="field" name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters"><input className="field" name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
        <Submit className="pill-green w-full">Create account</Submit>
      </ActionForm>
      <p className="mt-6 text-sm">Already have one? <Link href={`/login?next=${encodeURIComponent(next)}`} className="link">Sign in</Link></p>
    </AuthCard>
  );
}
