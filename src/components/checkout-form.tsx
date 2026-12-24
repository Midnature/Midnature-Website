"use client";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Totals } from "@/components/cart-view";
import { Field } from "@/components/form";
import { pay } from "@/components/razorpay";
import { cartActions, useQuote } from "@/lib/cart";
import { rupees } from "@/lib/format";
import { STATES } from "@/lib/states";
import type { Address } from "@/lib/types";

type Saved = Address & { id: string };
const BLANK: Address = { full_name: "", phone: "", line1: "", line2: "", city: "", state_code: "", state: "", pincode: "" };

export function CheckoutForm({ email: known, name, phone, saved }: { email: string | null; name: string | null; phone: string | null; saved: Saved[] }) {
  const router = useRouter();
  const [email, setEmail] = useState(known ?? "");
  const [a, setA] = useState<Address>(saved[0] ?? { ...BLANK, full_name: name ?? "", phone: phone ?? "" });
  const [chosen, setChosen] = useState<string | null>(null);
  const [who, setWho] = useState({ email: known ?? "", phone: a.phone }); // sent to pricing only once a field is finished
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { cart, quote: q, error: quoteError, busy, refresh } = useQuote({ ...who, state: a.state_code });
  const method = chosen ?? (q?.online_enabled ? "razorpay" : "cod");
  const set = (k: keyof Address) => (e: { target: { value: string } }) => setA((v) => ({ ...v, [k]: e.target.value }));

  if (!cart.items.length && !sending) return <p>Your cart is empty. <Link href="/shop" className="link">Shop honey and ghee</Link></p>;
  if (!q) return <p className={quoteError ? "text-bad" : "text-muted"}>{quoteError ?? "Loading your order…"}</p>;
  if (!q.online_enabled && !q.cod_enabled) return <p role="alert" className="rounded-md bg-warn-wash p-4 text-warn">We can&apos;t take orders online just yet. <Link href="/contact" className="link">Contact us</Link> and we&apos;ll help.</p>;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSending(true); setError(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...cart, coupon: q!.coupon_code, email: email.trim(), address: a, method, expected_total: q!.total, gstin: f.get("gstin"), business: f.get("business") }) });
      const json = await res.json();
      if (!res.ok) { setError(json.error); setSending(false); refresh(); return; }
      if (json.razorpay) await pay({ key: json.razorpay.key, order_id: json.razorpay.order_id, amount: json.razorpay.amount, name: a.full_name, email, phone: a.phone }).catch(() => false);
      cartActions.clear();
      router.push(`/order/${json.id}`);
    } catch {
      setError("We lost the connection. Check your email or order history before trying again, in case the order went through."); setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-8">
        <section className="card space-y-4 p-6"><h2 className="display text-xl">Contact</h2>
          <Field label="Email" hint={known ? undefined : <>For your order updates. <Link href="/login?next=/checkout" className="link">Sign in</Link> to use saved addresses.</>}>
            <input className="field" type="email" required autoComplete="email" value={email} readOnly={!!known} onChange={(e) => setEmail(e.target.value)} onBlur={() => setWho((w) => ({ ...w, email }))} />
          </Field>
        </section>
        <section className="card space-y-4 p-6"><h2 className="display text-xl">Delivery address</h2>
          {saved.length > 0 && (
            <Field label="Use a saved address">
              <select className="field" defaultValue={saved[0].id} onChange={(e) => { const s = saved.find((x) => x.id === e.target.value); setA(s ?? { ...BLANK, full_name: name ?? "", phone: phone ?? "" }); }}>
                {saved.map((s) => <option key={s.id} value={s.id}>{s.full_name}, {s.line1}, {s.city}</option>)}<option value="">A different address</option>
              </select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name"><input className="field" required minLength={2} autoComplete="name" value={a.full_name} onChange={set("full_name")} /></Field>
            <Field label="Mobile number"><input className="field" required type="tel" inputMode="tel" autoComplete="tel" value={a.phone} onChange={set("phone")} onBlur={() => setWho((w) => ({ ...w, phone: a.phone }))} /></Field>
          </div>
          <Field label="House, street and area"><input className="field" required minLength={3} autoComplete="address-line1" value={a.line1} onChange={set("line1")} /></Field>
          <Field label="Landmark (optional)"><input className="field" autoComplete="address-line2" value={a.line2 ?? ""} onChange={set("line2")} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="PIN code"><input className="field" required inputMode="numeric" pattern="[1-9][0-9]{5}" title="6-digit PIN code" autoComplete="postal-code" value={a.pincode} onChange={set("pincode")} /></Field>
            <Field label="City"><input className="field" required minLength={2} autoComplete="address-level2" value={a.city} onChange={set("city")} /></Field>
            <Field label="State"><select className="field" required value={a.state_code} onChange={set("state_code")}><option value="">Choose</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
          </div>
        </section>
        {q.gst && (
          <details className="text-sm"><summary className="link">Buying for a business? Add your GSTIN</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="Business name"><input className="field" name="business" autoComplete="organization" /></Field><Field label="GSTIN"><input className="field uppercase" name="gstin" maxLength={15} /></Field></div>
          </details>
        )}
        <fieldset className="card space-y-3 p-6"><legend className="display float-left mb-4 w-full text-xl">Payment</legend>
          {q.online_enabled && <label className="flex gap-3 rounded-xl border border-line p-4 has-checked:border-gold has-checked:bg-gold-wash/50"><input type="radio" name="method" checked={method === "razorpay"} onChange={() => setChosen("razorpay")} /><span>Pay online<span className="block text-sm text-muted">UPI, cards and net banking through Razorpay</span></span></label>}
          {q.cod_enabled && <label className="flex gap-3 rounded-xl border border-line p-4 has-checked:border-gold has-checked:bg-gold-wash/50"><input type="radio" name="method" checked={method === "cod"} onChange={() => setChosen("cod")} /><span>Cash on delivery<span className="block text-sm text-muted">Pay {rupees(q.total)} when it arrives</span></span></label>}
        </fieldset>
      </div>
      <aside className="card space-y-5 border-gold/50 p-6 lg:sticky lg:top-32 lg:self-start">
        <h2 className="display text-xl">Your order</h2>
        <ul className="space-y-2 text-sm">{q.lines.map((l) => <li key={l.variant_id} className="flex justify-between gap-4"><span>{l.quantity} × {l.name}, {l.label}</span><span className="tabular-nums">{rupees(l.gross)}</span></li>)}</ul>
        <Totals q={q} />
        {q.coupon_error && <p role="alert" className="text-sm text-bad">{q.coupon_error}. <button type="button" className="link" onClick={() => cartActions.setCoupon(null)}>Remove code</button></p>}
        {q.problems.map((p) => <p key={p.variant_id} role="alert" className="text-sm text-bad">{p.message}. <Link href="/cart" className="link">Edit cart</Link></p>)}
        {error && <p role="alert" className="rounded-md bg-bad-wash p-3 text-sm text-bad">{error}</p>}
        <button className="pill-gold w-full" disabled={sending || busy || q.problems.length > 0 || !!q.coupon_error}>{sending ? "Working…" : method === "cod" ? "Place order" : `Pay ${rupees(q.total)}`}</button>
      </aside>
    </form>
  );
}
