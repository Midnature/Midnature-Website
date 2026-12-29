import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { sendEnquiry } from "../actions";
import { Mail, PackageSearch } from "lucide-react";
import Link from "@/components/link";
import { SUPPORT_EMAIL, mailto } from "@/lib/contact";
import { getStore } from "@/lib/catalog";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";

export const metadata: Metadata = pageMeta({ title: "Contact Us", description: "Questions about honey, an order, bulk buying or corporate gifts? Email MIDNATURE or send us a message here.", path: "/contact" });
export default async function Contact({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const { subject } = await searchParams;
  const email = (await getStore()).settings.support_email || SUPPORT_EMAIL;
  return (
    <AuthCard title="Contact us" wide>
      <div className="-mt-2 mb-7 grid gap-3 sm:grid-cols-2">
        <a href={mailto(email, "Question for MIDNATURE")} className="flex items-start gap-3 rounded-2xl border border-line bg-wash p-4 transition-colors hover:border-gold"><Mail aria-hidden className="mt-0.5 shrink-0 text-honey" size={20} /><span><strong className="block">Email us</strong><span className="text-sm break-all text-muted">{email}</span></span></a>
        <a href={mailto(email, "Help with my order", "Order number: \nWhat went wrong: ")} className="flex items-start gap-3 rounded-2xl border border-line bg-wash p-4 transition-colors hover:border-gold"><PackageSearch aria-hidden className="mt-0.5 shrink-0 text-honey" size={20} /><span><strong className="block">Problem with an order?</strong><span className="text-sm text-muted">Email us your order number</span></span></a>
        <p className="text-sm text-muted sm:col-span-2">Only want to know where it is? <Link href="/track" className="link">Track your order</Link>. Or write to us here:</p>
      </div>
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
