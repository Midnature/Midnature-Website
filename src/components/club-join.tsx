"use client";
import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/form";
import Link from "@/components/link";
import { pay } from "@/components/razorpay";
import { MONTHS } from "@/lib/club-price";
import { rupees } from "@/lib/format";
import { PREVIEW_MESSAGE } from "@/lib/preview-message";
import { STATES } from "@/lib/states";

export function ClubJoin(p: { price: number; term: string; email: string; name: string; phone: string; state: string; month: number | null; birthday: boolean; open: boolean; mode: "live" | "test" | null; renew: boolean }) {
  const router = useRouter();
  const [s, set] = useState<{ busy?: boolean; error?: string }>({});
  const ready = p.open && !!p.mode;
  async function join(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    set({ busy: true });
    try {
      const r = await fetch("/api/club/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, expected: p.price }) });
      const j = await r.json();
      if (!r.ok) return set({ error: j.error });
      if (await pay({ key: j.key, order_id: j.order_id, amount: j.amount, name: String(f.full_name), email: p.email, phone: String(f.phone).replace(/\D/g, "").slice(-10) })) { router.push("/account/club?welcome=1"); return; }
      set({ error: "You closed the payment window, so nothing was charged. Press the button to open it again." });
    } catch (x) { set({ error: x instanceof Error && /payment window/.test(x.message) ? x.message : "We lost the connection. If you paid, your membership shows in your account in a minute, so check there before paying again." }); }
  }
  return (
    <form onSubmit={join} className="space-y-4">
      <p className="text-sm text-muted">For the account <strong className="break-all text-ink">{p.email}</strong></p>
      <Field label="Name on your card"><input className="field" name="full_name" required minLength={2} maxLength={60} defaultValue={p.name} autoComplete="name" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mobile number"><input className="field" name="phone" type="tel" inputMode="tel" required maxLength={16} defaultValue={p.phone} autoComplete="tel" /></Field>
        <Field label="State" hint="For your bill"><select className="field" name="state_code" required defaultValue={p.state} autoComplete="address-level1"><option value="">Choose</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
      </div>
      {p.month ? <input type="hidden" name="birth_month" value={p.month} /> : <Field label="Birthday month (optional)" hint={p.birthday ? "For your birthday-month treat. Choose carefully: it can only be set once. We don't ask for the day or year." : undefined}><select className="field" name="birth_month" defaultValue=""><option value="">Choose</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>}
      {p.mode === "test" && p.open && <p role="note" className="rounded-xl bg-warn-wash p-3 text-sm">TEST MODE: no real money is taken, and this membership is only for trying things out.</p>}
      {s.error && <p role="alert" className="rounded-xl bg-bad-wash p-3 text-sm text-bad">{s.error}</p>}
      <button className="pill-gold w-full" disabled={!ready || s.busy} aria-describedby={ready ? undefined : "club-closed"}>{!ready && <Lock aria-hidden size={16} />}{s.busy ? "Working…" : `Pay ${rupees(p.price)} and ${p.renew ? "renew" : "join"}`}</button>
      {!ready && <p id="club-closed" className="text-center text-sm text-muted">{p.open ? "Online payment isn't available yet." : PREVIEW_MESSAGE}</p>}
      <p className="text-center text-xs text-muted">By joining you accept the <Link href="/terms" className="link">terms</Link>. Questions? <Link href="/contact" className="link">Ask us first</Link>.</p>
    </form>
  );
}
