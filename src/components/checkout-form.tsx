"use client";
import { Check, ChevronLeft, Lock, MapPin, Truck, User, UserPlus } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CouponBox, Totals } from "@/components/cart-view";
import { Field } from "@/components/form";
import Link from "@/components/link";
import { pay } from "@/components/razorpay";
import { cartActions, useQuote } from "@/lib/cart";
import { rupees } from "@/lib/format";
import { NO_PAYMENT_MESSAGE, PREVIEW_MESSAGE } from "@/lib/preview-message";
import { STATES } from "@/lib/states";
import type { Address, Quote } from "@/lib/types";

type Saved = Address & { id: string };
type Details = Omit<Address, "state"> & { email: string; instructions: string; gstin: string; business: string };
type Review = { quote: Quote; open: boolean; methods: { online: boolean; cod: boolean; test?: boolean }; customer: Address & { email: string; instructions: string | null; gstin: string | null; business: string | null } };
const DRAFT = "midnature-checkout"; // this tab only, so signing in halfway loses nothing
const BLANK: Details = { email: "", full_name: "", phone: "", line1: "", line2: "", city: "", state_code: "", pincode: "", instructions: "", gstin: "", business: "" };
const pick = (s: Address) => ({ full_name: s.full_name, phone: s.phone, line1: s.line1, line2: s.line2 ?? "", city: s.city, state_code: s.state_code, pincode: s.pincode });

const Steps = ({ at }: { at: 1 | 2 }) => (
  <ol className="mb-6 flex items-center gap-2 text-sm font-semibold sm:mb-8 sm:gap-3">
    {["Cart", "Details", "Review"].map((n, i) => (
      <li key={n} aria-current={i === at ? "step" : undefined} className="flex items-center gap-2 sm:gap-3">
        {i > 0 && <span aria-hidden="true" className={`h-px w-5 sm:w-12 ${i <= at ? "bg-gold" : "bg-line"}`} />}
        <span className={`grid size-7 place-items-center rounded-full text-xs ${i < at ? "bg-gold text-brand-dark" : i === at ? "bg-brand text-white" : "border border-line bg-white text-muted"}`}>{i < at ? <Check aria-hidden size={14} /> : i + 1}</span>
        {i === 0 ? <Link href="/cart" className="hover:underline">{n}</Link> : <span className={i > at ? "text-muted" : ""}>{n}</span>}
      </li>
    ))}
  </ol>
);
const Card = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <section className="card p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="display text-xl">{title}</h2>{action}</div>{children}</section>
);
const PreviewNote = ({ text }: { text: string }) => <p role="note" className="flex items-start gap-3 rounded-2xl border border-gold bg-gold-wash p-4 font-semibold"><Lock aria-hidden size={19} className="mt-0.5 shrink-0 text-honey" />{text}</p>;

function Items({ q }: { q: Quote }) {
  return (
    <ul className="divide-y divide-line">
      {q.lines.map((l) => {
        const problem = q.problems.find((p) => p.variant_id === l.variant_id);
        return (
          <li key={l.variant_id} className="flex gap-3 py-3 first:pt-0">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-sand">{l.image_url && <Image src={l.image_url} alt="" fill sizes="56px" className="object-cover" />}</div>
            <div className="min-w-0 flex-1 text-sm"><p className="font-semibold">{l.name}</p><p className="text-muted">{l.label}, {l.quantity} × {rupees(l.unit)}</p>{problem && <p className="text-bad">{problem.message}</p>}</div>
            <p className="text-sm font-semibold tabular-nums">{rupees(l.gross)}</p>
          </li>
        );
      })}
    </ul>
  );
}

export function CheckoutForm({ email: known, name, phone, saved, tryItems, note }: { email: string | null; name: string | null; phone: string | null; saved: Saved[]; tryItems: string[]; note: string | null }) {
  const router = useRouter();
  const [d, setD] = useState<Details>(() => ({ ...BLANK, ...(saved[0] ? pick(saved[0]) : { full_name: name ?? "", phone: phone ?? "" }), email: known ?? "" }));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [chosen, setChosen] = useState<"razorpay" | "cod" | null>(null);
  const [who, setWho] = useState({ email: known ?? "", phone: d.phone }); // sent to pricing only once a field is finished
  const form = useRef<HTMLFormElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const { cart, quote: q, error: quoteError } = useQuote({ ...who, state: d.state_code });

  // What was typed before signing in or signing up comes back, without overwriting what the account already knows.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const kept = JSON.parse(sessionStorage.getItem(DRAFT) ?? "null") as Partial<Details> | null;
        if (!kept) return;
        setD((v) => { const next = { ...v }; for (const k of Object.keys(BLANK) as (keyof Details)[]) if (typeof kept[k] === "string" && kept[k] && (!v[k] || k === "instructions")) next[k] = kept[k]; return next; });
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const change = (k: keyof Details, value: string) => {
    setD((v) => { const next = { ...v, [k]: value }; try { sessionStorage.setItem(DRAFT, JSON.stringify(next)); } catch {} return next; });
    if (fields[k]) setFields((f) => { const next = { ...f }; delete next[k]; return next; });
  };
  const keep = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify(d)); } catch {} };
  const box = (k: keyof Details, label: string, rest: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: ReactNode) => (
    <Field label={label} hint={fields[k] ? <span id={`${k}-problem`} role="alert" className="text-bad">{fields[k]}</span> : hint}>
      <input className={`field ${fields[k] ? "border-bad!" : ""}`} name={k} value={d[k] ?? ""} aria-invalid={!!fields[k]} aria-describedby={fields[k] ? `${k}-problem` : undefined} onChange={(e) => change(k, e.target.value)} {...rest} />
    </Field>
  );
  const send = () => ({ ...cart, email: d.email.trim(), address: { full_name: d.full_name, phone: d.phone, line1: d.line1, line2: d.line2, city: d.city, state_code: d.state_code, pincode: d.pincode }, instructions: d.instructions, gstin: d.gstin, business: d.business });
  const show = (r: Review | null) => { setReview(r); requestAnimationFrame(() => { top.current?.scrollIntoView({ block: "start" }); top.current?.focus({ preventScroll: true }); }); };

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setError(null); setFields({});
    try {
      const res = await fetch("/api/checkout/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(send()) });
      const json = await res.json();
      if (res.ok) show(json);
      else {
        setError(json.error); setFields(json.fields ?? {});
        const first = [...(form.current?.elements ?? [])].find((x) => (x as HTMLInputElement).name && json.fields?.[(x as HTMLInputElement).name]) as HTMLElement | undefined;
        first?.focus();
      }
    } catch { setError("We lost the connection. Check your internet and try again."); }
    setBusy(false);
  }

  /** Runs only once ordering is open. The server checks that again, whatever this page says. */
  async function place(r: Review, method: "razorpay" | "cod") {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...send(), coupon: r.quote.coupon_code, method, expected_total: r.quote.total }) });
      const json = await res.json();
      if (!res.ok) { setBusy(false); await check(); setError(json.error); return; }
      if (json.razorpay) await pay({ key: json.razorpay.key, order_id: json.razorpay.order_id, amount: json.razorpay.amount, name: r.customer.full_name, email: r.customer.email, phone: r.customer.phone }).catch(() => false);
      try { sessionStorage.removeItem(DRAFT); } catch {}
      router.push(`/order/${json.id}`);
      cartActions.clear();
    } catch { setError("We lost the connection. Check your email or order history before trying again, in case the order went through."); setBusy(false); }
  }

  if (!cart.items.length && !busy) return (
    <div className="card border-dashed px-5 py-14 text-center"><p className="text-muted">Your cart is empty.</p><Link href="/shop" className="pill-green mt-5">Shop honey and ghee</Link>
      {tryItems.length > 0 && <div className="mx-auto mt-8 max-w-md border-t border-line pt-6"><p className="text-sm text-muted">Test site only: nothing is in stock yet, so use these to look through checkout. Nothing can be ordered.</p><button className="pill-line mt-4" onClick={() => tryItems.forEach((v) => cartActions.add(v, 1))}>Try checkout with sample items</button></div>}
    </div>
  );
  if (!q) return <p role={quoteError ? "alert" : undefined} className={quoteError ? "text-bad" : "text-muted"}>{quoteError ?? "Loading your order…"}</p>;

  if (review) {
    const r = review, c = r.customer;
    const method = chosen ?? (r.methods.online ? "razorpay" : "cod");
    const ready = r.open && (r.methods.online || r.methods.cod) && !r.quote.problems.length && !r.quote.coupon_error;
    const closed = !r.open ? PREVIEW_MESSAGE : !r.methods.online && !r.methods.cod ? NO_PAYMENT_MESSAGE : null;
    const option = (value: "razorpay" | "cod", title: string, text: string, on: boolean, why: string) => (
      <label className={`flex gap-3 rounded-xl border border-line p-4 ${on ? "has-checked:border-gold has-checked:bg-gold-wash/50" : "bg-wash text-muted"}`}>
        <input type="radio" name="method" className="mt-1" disabled={!on} checked={on && method === value} onChange={() => setChosen(value)} /><span><span className="font-semibold">{title}</span><span className="block text-sm">{on ? text : why}</span></span>
      </label>
    );
    return (
      <div ref={top} tabIndex={-1} className="scroll-mt-32 outline-none">
        <Steps at={2} />
        <div className="grid gap-5 lg:grid-cols-[1fr_24rem] lg:gap-10">
          <div className="min-w-0 space-y-5">
            {closed && <PreviewNote text={closed} />}
            <h2 className="sr-only">Review your order</h2>
            <Card title="Contact and delivery" action={<button className="link text-sm" onClick={() => show(null)}>Edit<span className="sr-only"> contact and delivery</span></button>}>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted">Contact</dt><dd className="font-semibold">{c.full_name}</dd><dd className="break-words">{c.email}</dd><dd>{c.phone}</dd></div>
                <div><dt className="text-muted">Deliver to</dt><dd>{[c.line1, c.line2].filter(Boolean).join(", ")}</dd><dd>{c.city}, {c.state} {c.pincode}</dd></div>
                {c.instructions && <div className="sm:col-span-2"><dt className="text-muted">Delivery instructions</dt><dd className="break-words">{c.instructions}</dd></div>}
                {(c.gstin || c.business) && <div className="sm:col-span-2"><dt className="text-muted">Business bill</dt><dd>{[c.business, c.gstin && `GSTIN ${c.gstin}`].filter(Boolean).join(", ")}</dd></div>}
              </dl>
            </Card>
            <Card title="Items" action={<Link href="/cart" className="link text-sm">Edit<span className="sr-only"> cart</span></Link>}><Items q={r.quote} /></Card>
            <Card title="Payment">
              <fieldset className="space-y-3"><legend className="sr-only">How you&apos;ll pay</legend>
                {option("razorpay", "Pay online", r.methods.test ? "TEST MODE: no real money is taken, and the order won't be sent" : "UPI, cards and net banking through Razorpay", r.methods.online, "Not available yet")}
                {option("cod", "Cash on delivery", `Pay ${rupees(r.quote.total)} when it arrives`, r.methods.cod, r.open ? "For active Harvest Club members" : "Not available yet. It will be for active Harvest Club members.")}
              </fieldset>
            </Card>
          </div>
          <aside className="card h-fit space-y-4 border-gold/50 p-5 sm:p-6 lg:sticky lg:top-32">
            <h2 className="display text-xl">Amount to pay</h2>
            <Totals q={r.quote} />
            {r.quote.coupon_error && <p role="alert" className="text-sm text-bad">{r.quote.coupon_error}. <button type="button" className="link" onClick={() => { cartActions.setCoupon(null); show(null); }}>Remove code</button></p>}
            {r.quote.problems.length > 0 && <p role="alert" className="text-sm text-bad">Something in your cart isn&apos;t available, so it couldn&apos;t be ordered as it is.</p>}
            {error && <p role="alert" className="rounded-md bg-bad-wash p-3 text-sm text-bad">{error}</p>}
            {!closed
              ? <button className="pill-gold w-full" disabled={!ready || busy} onClick={() => place(r, method)}>{busy ? "Working…" : method === "cod" ? "Place order" : `Pay ${rupees(r.quote.total)}`}</button>
              : <><button className="pill-gold w-full" disabled aria-describedby="why-closed"><Lock aria-hidden size={16} />Place order</button><p id="why-closed" className="text-center text-sm text-muted">{closed}</p></>}
            <button className="link mx-auto flex items-center gap-1 text-sm" onClick={() => show(null)}><ChevronLeft aria-hidden size={15} />Back to details</button>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-32 outline-none">
      <Steps at={1} />
      <form ref={form} onSubmit={check} noValidate className="grid gap-5 lg:grid-cols-[1fr_24rem] lg:gap-10">
        <div className="min-w-0 space-y-5">
          {known ? <p className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-good-wash px-4 py-3 text-sm"><User aria-hidden size={16} className="text-good" />Signed in as <strong className="break-all">{known}</strong></p> : (
            <section aria-label="How to check out" className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
              <div className="rounded-2xl border-2 border-gold bg-white p-4"><p className="flex items-center gap-2 font-semibold"><Check aria-hidden size={17} className="text-good" />Guest checkout</p><p className="mt-1 text-sm text-muted">No account needed. Fill in your details below.</p></div>
              <Link href="/login?next=/checkout" onClick={keep} className="rounded-2xl border border-line bg-white p-4 transition-colors hover:border-gold hover:bg-gold-wash"><span className="flex items-center gap-2 font-semibold"><User aria-hidden size={17} className="text-honey" />Sign in</span><span className="mt-1 block text-sm text-muted">Use your saved details and addresses.</span></Link>
              <Link href="/signup?next=/checkout" onClick={keep} className="rounded-2xl border border-line bg-white p-4 transition-colors hover:border-gold hover:bg-gold-wash"><span className="flex items-center gap-2 font-semibold"><UserPlus aria-hidden size={17} className="text-honey" />Create an account</span><span className="mt-1 block text-sm text-muted">Save your details and see all your orders.</span></Link>
            </section>
          )}
          <Card title="Contact"><div className="grid gap-4 sm:grid-cols-2">
            {box("full_name", "Full name", { required: true, autoComplete: "name", maxLength: 120 })}
            {box("phone", "Mobile number", { required: true, type: "tel", inputMode: "tel", autoComplete: "tel", maxLength: 16, onBlur: () => setWho((w) => ({ ...w, phone: d.phone })) }, "For delivery, and to track your order")}
            <div className="sm:col-span-2">{box("email", "Email", { required: true, type: "email", autoComplete: "email", maxLength: 200, readOnly: !!known, onBlur: () => setWho((w) => ({ ...w, email: d.email })) }, "For your order updates and bill")}</div>
          </div></Card>
          <Card title="Delivery address"><div className="space-y-4">
            {saved.length > 0 && (
              <Field label="Use a saved address">
                <select className="field" value={saved.find((s) => JSON.stringify(pick(s)) === JSON.stringify({ full_name: d.full_name, phone: d.phone, line1: d.line1, line2: d.line2, city: d.city, state_code: d.state_code, pincode: d.pincode }))?.id ?? ""} onChange={(e) => { const s = saved.find((x) => x.id === e.target.value); setFields({}); setD((v) => ({ ...v, ...(s ? pick(s) : { full_name: name ?? "", phone: phone ?? "", line1: "", line2: "", city: "", state_code: "", pincode: "" }) })); }}>
                  {saved.map((s) => <option key={s.id} value={s.id}>{s.full_name}, {s.line1}, {s.city}</option>)}<option value="">A different address</option>
                </select>
              </Field>
            )}
            {box("line1", "House, street and area", { required: true, autoComplete: "address-line1", maxLength: 200 })}
            {box("line2", "Landmark (optional)", { autoComplete: "address-line2", maxLength: 200 })}
            <div className="grid gap-4 sm:grid-cols-3">
              {box("pincode", "PIN code", { required: true, inputMode: "numeric", autoComplete: "postal-code", maxLength: 6 })}
              {box("city", "City", { required: true, autoComplete: "address-level2", maxLength: 80 })}
              <Field label="State" hint={fields.state_code && <span id="state-problem" role="alert" className="text-bad">{fields.state_code}</span>}><select className={`field ${fields.state_code ? "border-bad!" : ""}`} name="state_code" required aria-invalid={!!fields.state_code} aria-describedby={fields.state_code ? "state-problem" : undefined} autoComplete="address-level1" value={d.state_code} onChange={(e) => change("state_code", e.target.value)}><option value="">Choose</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
            </div>
            <Field label="Delivery instructions (optional)" hint={fields.instructions ? <span role="alert" className="text-bad">{fields.instructions}</span> : "For example, leave it with the guard or call before coming"}><textarea className="field" name="instructions" rows={2} maxLength={300} value={d.instructions} onChange={(e) => change("instructions", e.target.value)} /></Field>
            <p className="flex items-start gap-2.5 rounded-xl bg-wash p-3 text-sm text-muted"><Truck aria-hidden size={17} className="mt-0.5 shrink-0 text-honey" /><span>{q.shipping ? `Delivery costs ${rupees(q.shipping)}` : "Delivery is free"}{q.shipping > 0 && q.free_shipping_over ? `, and is free from ${rupees(q.free_shipping_over)}` : ""}. We deliver within India. <Link href="/shipping-returns" className="link">Shipping and returns</Link></span></p>
          </div></Card>
          {q.gst && (
            <details className="card p-5 sm:p-6" open={!!(d.gstin || fields.gstin)}><summary className="font-semibold">Buying for a business? Add your GSTIN (optional)</summary>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">{box("business", "Business name", { autoComplete: "organization", maxLength: 160 })}{box("gstin", "GSTIN", { maxLength: 15, className: `field uppercase ${fields.gstin ? "border-bad!" : ""}` })}</div>
            </details>
          )}
        </div>
        <aside className="card h-fit space-y-5 border-gold/50 p-5 sm:p-6 lg:sticky lg:top-32">
          <div className="flex items-center justify-between"><h2 className="display text-xl">Your order</h2><Link href="/cart" className="link text-sm">Edit cart</Link></div>
          <Items q={q} />
          <CouponBox q={q} inside />
          <Totals q={q} />
          {(error || quoteError) && <p role="alert" className="rounded-md bg-bad-wash p-3 text-sm text-bad">{error ?? quoteError}</p>}
          <button type="submit" className="pill-gold w-full" disabled={busy}><MapPin aria-hidden size={16} />{busy ? "Checking…" : "Review your order"}</button>
          <p className="text-center text-sm text-muted">You&apos;ll see everything once more{note ? `. ${note}` : " before you pay."}</p>
        </aside>
      </form>
    </div>
  );
}
