"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createOfflineBill } from "@/app/admin/actions";
import { Field } from "@/components/form";
import { Panel } from "@/components/ui";
import { fromPaise, rupees, toPaise } from "@/lib/format";
import { previewTotals, type BillLine, type OfflineBill } from "@/lib/offline";
import { STATES } from "@/lib/states";

type Pack = { id: string; name: string; label: string; price: number; hsn: string; rate: number };
const blank = (): BillLine => ({ key: crypto.randomUUID(), name: "", label: "", hsn: "", quantity: "1", price: "", rate: "" });

export function OfflineForm({ packs, canGst, gstOn, home, included, old, replaces }: { packs: Pack[]; canGst: boolean; gstOn: boolean; home: string | null; included: boolean; old: OfflineBill | null; replaces: string | null }) {
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID()); // the same bill, however often the button is pressed
  const [lines, setLines] = useState<BillLine[]>(() => old?.data.lines?.map((l) => ({ key: crypto.randomUUID(), name: l.name, label: l.label ?? "", hsn: l.hsn ?? "", quantity: String(l.quantity), price: fromPaise(l.unit), rate: String(l.rate || "") })) ?? []);
  const [gst, setGst] = useState(canGst && (old ? old.gst_applied : gstOn));
  const [incl, setIncl] = useState(old ? old.data.gst_included : included);
  const [state, setState] = useState(old?.data.buyer.state_code ?? "");
  const [kind, setKind] = useState(old?.data.discount ? "fixed" : "none");
  const [off, setOff] = useState(old?.data.discount ? fromPaise(old.data.discount) : "");
  const [paid, setPaid] = useState(old ? old.payment_status : "paid");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: string, k: keyof BillLine, v: string) => setLines((l) => l.map((x) => (x.key === key ? { ...x, [k]: v } : x)));
  const nums = lines.map((l) => ({ quantity: /^\d{1,5}$/.test(l.quantity) ? Number(l.quantity) : 0, unit: toPaise(l.price) ?? 0, rate: Number(l.rate) || 0 }));
  const subtotal = nums.reduce((n, l) => n + l.quantity * l.unit, 0);
  const discount = kind === "percent" ? Math.round((subtotal * Math.min(Number(off) || 0, 100)) / 100) : kind === "fixed" ? toPaise(off) ?? 0 : 0;
  const t = previewTotals(nums, { gst, included: incl, interstate: gst && !!state && state !== home, discount });
  const row = (k: string, v: string, b = false) => <div className={`flex justify-between py-1 ${b ? "mt-1 border-t border-line pt-2 text-lg font-semibold" : ""}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
  const b = old?.data.buyer;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim();
    const bad = lines.find((l) => !l.name.trim() || toPaise(l.price) === null || !/^[1-9]\d{0,4}$/.test(l.quantity));
    if (!lines.length) return setError("Add at least one item");
    if (bad) return setError(`Check the name, quantity and price of ${bad.name || "each item"}`);
    if (kind !== "none" && (kind === "percent" ? !/^\d{1,2}(\.\d{1,2})?$/.test(off) : toPaise(off) === null)) return setError("Check the discount");
    setBusy(true); setError(null);
    const r = await createOfflineBill({
      id, replaces, gst, gst_included: incl, discount_kind: kind as "none", discount_value: kind === "percent" ? Number(off) : kind === "fixed" ? toPaise(off)! : 0,
      customer: { name: v("name"), phone: v("phone"), email: v("email"), line1: v("line1"), line2: v("line2"), city: v("city"), pincode: v("pincode"), state_code: state, business: v("business"), gstin: v("gstin") },
      payment_method: v("payment_method") as "cash", payment_status: paid, payment_reference: v("payment_reference"), note: v("note"),
      lines: lines.map((l) => ({ name: l.name, label: l.label, hsn: l.hsn, quantity: Number(l.quantity), unit: toPaise(l.price)!, rate: Number(l.rate) || 0 })),
    }).catch(() => ({ error: "We lost the connection. Press Save again: it won't make a second bill." } as { id?: string; error?: string }));
    if (r.id) router.push(`/admin/offline-bills/${r.id}`); else { setError(r.error ?? "That didn't save. Try again."); setBusy(false); }
  }
  return (
    <form onSubmit={save} className="grid items-start gap-6 xl:grid-cols-[1.7fr_1fr]">
      <div className="min-w-0 space-y-6">
        <Panel title="Customer"><div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input className="field" name="name" required minLength={2} maxLength={120} defaultValue={old?.customer_name} /></Field><Field label="Phone"><input className="field" name="phone" type="tel" inputMode="tel" maxLength={16} defaultValue={old?.customer_phone ?? ""} /></Field><Field label="Email"><input className="field" name="email" type="email" maxLength={200} defaultValue={old?.customer_email ?? ""} /></Field><Field label="State" hint={gst ? "Leave empty for your own state" : undefined}><select className="field" value={state} onChange={(e) => setState(e.target.value)}><option value="">Not given</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field></div>
          <details className="mt-4 text-sm" open={!!(b?.line1 || b?.gstin)}><summary className="link">Address and business details (optional)</summary><div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="Address"><input className="field" name="line1" maxLength={200} defaultValue={b?.line1} /></Field><Field label="Address, second line"><input className="field" name="line2" maxLength={200} defaultValue={b?.line2 ?? ""} /></Field><Field label="City"><input className="field" name="city" maxLength={80} defaultValue={b?.city} /></Field><Field label="PIN code"><input className="field" name="pincode" inputMode="numeric" maxLength={6} defaultValue={b?.pincode} /></Field><Field label="Business name"><input className="field" name="business" maxLength={160} defaultValue={b?.business} /></Field><Field label="Customer's GSTIN"><input className="field uppercase" name="gstin" maxLength={15} defaultValue={b?.gstin} /></Field></div></details></Panel>
        <Panel title="Items">
          <ul className="space-y-4">{lines.map((l, i) => (
            <li key={l.key} className="grid grid-cols-6 gap-2.5 rounded-lg border border-line bg-cream p-3">
              <label className="col-span-6 text-xs text-muted sm:col-span-4">Item<input className="field mt-0.5" value={l.name} maxLength={140} required onChange={(e) => set(l.key, "name", e.target.value)} /></label>
              <label className="col-span-6 text-xs text-muted sm:col-span-2">Size<input className="field mt-0.5" value={l.label} maxLength={60} onChange={(e) => set(l.key, "label", e.target.value)} /></label>
              <label className="col-span-2 text-xs text-muted">Quantity<input className="field mt-0.5" inputMode="numeric" value={l.quantity} required onChange={(e) => set(l.key, "quantity", e.target.value)} /></label>
              <label className="col-span-2 text-xs text-muted">Price each (₹)<input className="field mt-0.5" inputMode="decimal" value={l.price} required onChange={(e) => set(l.key, "price", e.target.value)} /></label>
              {gst ? <label className="col-span-2 text-xs text-muted">GST %<input className="field mt-0.5" inputMode="decimal" value={l.rate} onChange={(e) => set(l.key, "rate", e.target.value)} /></label> : <span className="col-span-2" />}
              {gst && <label className="col-span-3 text-xs text-muted">HSN<input className="field mt-0.5" inputMode="numeric" maxLength={8} value={l.hsn} onChange={(e) => set(l.key, "hsn", e.target.value)} /></label>}
              <div className={`flex items-end justify-between gap-3 text-sm ${gst ? "col-span-3" : "col-span-6"}`}><button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-bad" onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))}><Trash2 aria-hidden size={15} />Remove<span className="sr-only"> item {i + 1}</span></button><span className="pb-1.5 font-semibold tabular-nums">{rupees(nums[i].quantity * nums[i].unit)}</span></div>
            </li>))}</ul>
          <div className="mt-4 flex flex-wrap gap-2.5"><select className="field max-w-sm" value="" aria-label="Add a product" onChange={(e) => { const p = packs.find((x) => x.id === e.target.value); if (p) setLines((l) => [...l, { ...blank(), name: p.name, label: p.label, hsn: p.hsn, price: fromPaise(p.price), rate: String(p.rate || "") }]); }}><option value="">Add a product…</option>{packs.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.label}, {rupees(p.price)}</option>)}</select><button type="button" className="btn-plain" onClick={() => setLines((l) => [...l, blank()])}><Plus aria-hidden size={15} />Something else</button></div>
        </Panel>
      </div>
      <div className="space-y-6 xl:sticky xl:top-6">
        <Panel title="Discount and GST"><div className="space-y-4"><div className="grid grid-cols-2 gap-3"><Field label="Discount"><select className="field" value={kind} onChange={(e) => { setKind(e.target.value); setOff(""); }}><option value="none">None</option><option value="percent">Percentage</option><option value="fixed">Amount (₹)</option></select></Field>{kind !== "none" && <Field label={kind === "percent" ? "Percent off" : "Amount off (₹)"}><input className="field" inputMode="decimal" value={off} onChange={(e) => setOff(e.target.value)} /></Field>}</div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={gst} disabled={!canGst} onChange={(e) => setGst(e.target.checked)} /><span>Add GST to this bill{!canGst && <span className="block text-xs text-muted">Add your GSTIN and state in Settings to use this.</span>}</span></label>
          {gst && <Field label="The prices above"><select className="field" value={incl ? "in" : "ex"} onChange={(e) => setIncl(e.target.value === "in")}><option value="in">Already include GST</option><option value="ex">Don&apos;t include GST: add it</option></select></Field>}</div></Panel>
        <Panel title="Payment"><div className="space-y-4"><Field label="Status"><select className="field" value={paid} onChange={(e) => setPaid(e.target.value as "paid")}><option value="paid">Paid</option><option value="unpaid">Not paid yet</option></select></Field><Field label={paid === "paid" ? "Paid by" : "Will pay by"}><select className="field" name="payment_method" defaultValue={old?.payment_method ?? "cash"}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></Field><Field label="Reference (optional)"><input className="field" name="payment_reference" maxLength={80} defaultValue={old?.payment_reference ?? ""} /></Field><Field label="Note on the bill (optional)"><input className="field" name="note" maxLength={300} defaultValue={old?.note ?? ""} /></Field></div></Panel>
        <section className="panel p-4"><dl className="text-sm">{row("Items", rupees(t.subtotal))}{t.discount > 0 && row("Discount", "-" + rupees(t.discount))}{gst && row(incl ? "GST included" : "GST", rupees(t.tax))}{row("Total", rupees(t.total), true)}</dl>
          {error && <p role="alert" className="mt-3 rounded-md bg-bad-wash p-3 text-sm text-bad">{error}</p>}
          <button className="btn-main mt-4 w-full" disabled={busy}>{busy ? "Saving…" : replaces ? "Save the corrected bill" : "Save bill"}</button><p className="mt-2 text-xs text-muted">Saving gives it the next number. After that it can be cancelled or corrected, not edited.</p></section>
      </div>
    </form>
  );
}
