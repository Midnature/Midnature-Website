import type { Metadata } from "next";
import { sendEnquiry } from "../actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Contact us", description: "Get in touch with MIDNATURE.", alternates: { canonical: "/contact" } };
export default async function Contact({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const { subject } = await searchParams;
  return (
    <AuthCard title="Contact us" wide>
      <ActionForm action={sendEnquiry} resetOnOk>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input className="field" name="name" required autoComplete="name" /></Field><Field label="Email"><input className="field" name="email" type="email" required autoComplete="email" /></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Phone (optional)"><input className="field" name="phone" type="tel" maxLength={20} autoComplete="tel" /></Field><Field label="Subject (optional)"><input className="field" name="subject" maxLength={160} defaultValue={String(subject ?? "").slice(0, 160)} /></Field></div>
        <Field label="Message"><textarea className="field" name="message" rows={6} required minLength={10} maxLength={4000} /></Field>
        <div aria-hidden className="absolute -left-[9999px]"><input name="website" tabIndex={-1} autoComplete="off" /></div>
        <Submit className="pill-green">Send message</Submit>
      </ActionForm>
    </AuthCard>
  );
}
