import type { Metadata } from "next";
import Link from "@/components/link";
import { redirect } from "next/navigation";
import { login } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";
import { getUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const q = await searchParams;
  const next = safeNext(q.next);
  if (await getUser()) redirect(next);
  return (
    <AuthCard title="Sign in">
      {q.problem && <p role="alert" className="mb-4 rounded-md bg-bad-wash p-3 text-sm text-bad">That link has expired or was opened in a different browser. Sign in, or ask for a new one.</p>}
      <ActionForm action={login}>
        <input type="hidden" name="next" value={next} />
        <Field label="Email"><input className="field" name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password"><input className="field" name="password" type="password" required autoComplete="current-password" /></Field>
        <Submit className="pill-green w-full">Sign in</Submit>
      </ActionForm>
      <p className="mt-6 flex justify-between text-sm"><Link href={`/signup?next=${encodeURIComponent(next)}`} className="link">Create an account</Link><Link href="/forgot-password" className="link">Forgot password?</Link></p>
    </AuthCard>
  );
}
