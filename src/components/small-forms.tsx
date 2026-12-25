"use client";
import { useActionState, useEffect, useState } from "react";
import { joinNewsletter, notifyMe } from "@/app/(store)/actions";
import { Submit } from "@/components/form";
import { welcomed } from "@/lib/welcomed";

export function NotifyMe({ productId, name, out }: { productId: string; name: string; out?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, run] = useActionState(notifyMe, null);
  if (state?.ok) return <p role="status" className="rounded-xl bg-good-wash px-4 py-3 text-sm font-medium text-good">{state.ok}</p>;
  if (!open) return <div className="space-y-2">{out && <p className="text-sm font-semibold text-bad">Out of stock</p>}<button className="pill-line w-full" onClick={() => setOpen(true)}>Notify me<span className="sr-only"> about {name}</span></button></div>;
  return (
    <form action={run}>
      <input type="hidden" name="product_id" value={productId} />
      <label className="block text-sm font-medium">Email<input autoFocus className="field mt-1 rounded-xl" type="email" name="email" required maxLength={200} autoComplete="email" /></label>
      <label className="mt-2 block text-sm font-medium">Phone <span className="font-normal text-muted">(optional)</span><input className="field mt-1 rounded-xl" type="tel" inputMode="tel" name="phone" maxLength={16} autoComplete="tel" /></label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <Submit className="pill-green mt-2 min-h-11! w-full">{out ? "Tell me when it's back" : "Tell me when it launches"}</Submit>
      {state?.error && <p role="alert" className="mt-2 text-sm text-bad">{state.error}</p>}
    </form>
  );
}

export function Newsletter() {
  const [state, run] = useActionState(joinNewsletter, null);
  useEffect(() => { if (state?.ok) welcomed(); }, [state]);
  return (
    <form action={run} className="mt-4">
      <div className="flex rounded-full border border-gold/35 bg-brand-dark/70 p-1.5 focus-within:border-gold">
        <label htmlFor="nl" className="sr-only">Your email address</label>
        <input id="nl" name="email" type="email" required autoComplete="email" placeholder="Your email address" className="min-w-0 flex-1 bg-transparent px-4 text-base text-white outline-none placeholder:text-white/60" />
        <Submit className="pill-gold min-h-11! px-6! py-2!">Join</Submit>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-gold-light">{state?.ok ?? state?.error}</p>
    </form>
  );
}
