import { FileLink } from "@/components/file-link";
import { addExpenseCategory, saveExpense, voidExpense } from "../actions";
import { Period } from "@/components/admin/period";
import { ActionForm, Field, Submit } from "@/components/form";
import { Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, fromPaise, method, rupees, today } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Expenses" };
type E = { id: string; category_id: string; spent_on: string; description: string; vendor: string | null; amount_paise: number; claimable_gst_paise: number; payment_method: string | null; reference: string | null; category: { name: string } };
export default async function Expenses({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const r = range(await searchParams);
  const { supabase: db } = await requireAdmin();
  const [rows, cats, b] = await Promise.all([db.from("expenses").select("*, category:expense_categories(name)").is("voided_at", null).gte("spent_on", r.from).lte("spent_on", r.to).order("spent_on", { ascending: false }).order("created_at", { ascending: false }).then(must), db.from("expense_categories").select("id, name").eq("is_active", true).order("name").then(must), db.from("business_settings").select("gst_enabled").single().then(must)]);
  const list = rows as E[], cost = (e: E) => e.amount_paise - e.claimable_gst_paise;
  const by = Object.entries(list.reduce<Record<string, number>>((m, e) => ({ ...m, [e.category.name]: (m[e.category.name] ?? 0) + cost(e) }), {})).sort((a, z) => z[1] - a[1]);
  const q = new URLSearchParams(r).toString();
  const form = (e?: E) => (
    <ActionForm action={saveExpense} resetOnOk={!e}>{e && <input type="hidden" name="id" value={e.id} />}
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Date"><input className="field" type="date" name="spent_on" required max={today()} defaultValue={e?.spent_on ?? today()} /></Field><Field label="Category"><select className="field" name="category_id" required defaultValue={e?.category_id ?? ""}><option value="">Choose</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Amount paid (₹)"><input className="field" name="amount" inputMode="decimal" required defaultValue={fromPaise(e?.amount_paise)} /></Field>{b.gst_enabled || e?.claimable_gst_paise ? <Field label="GST you'll claim back (₹)" hint="Not counted as a cost"><input className="field" name="claimable" inputMode="decimal" defaultValue={e?.claimable_gst_paise ? fromPaise(e.claimable_gst_paise) : ""} /></Field> : <Field label="Paid to"><input className="field" name="vendor" defaultValue={e?.vendor ?? ""} /></Field>}</div>
      <Field label="What for"><input className="field" name="description" required defaultValue={e?.description} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">{(b.gst_enabled || !!e?.claimable_gst_paise) && <Field label="Paid to"><input className="field" name="vendor" defaultValue={e?.vendor ?? ""} /></Field>}<Field label="Paid by"><select className="field" name="payment_method" defaultValue={e?.payment_method ?? "upi"}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option></select></Field><Field label="Bill number"><input className="field" name="reference" defaultValue={e?.reference ?? ""} /></Field></div><Submit>Save expense</Submit></ActionForm>
  );
  return (
    <><PageHead title="Expenses"><Period {...r} />{(["xlsx", "csv", "pdf"] as const).map((x) => <FileLink key={x} className="btn-plain" href={`/admin/reports/download?report=expenses&format=${x}&download=1&${q}`}>{x.toUpperCase()}</FileLink>)}</PageHead>
      <p className="mb-6 rounded-lg bg-gold-wash p-4 text-sm">Don&apos;t add the honey and ghee you buy for sale here. Enter those as <strong>Stock arrived</strong> in Inventory, so their cost is counted when each jar sells. Razorpay&apos;s fees are recorded for you.</p>
      <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title={`${rupees(list.reduce((n, e) => n + cost(e), 0))} spent`} flush>{list.length ? <ul className="divide-y divide-line">{list.map((e) => <li key={e.id}><details><summary className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 hover:bg-gold-wash"><span>{e.description}<span className="block text-sm text-muted">{date(e.spent_on)}, {e.category.name}{e.vendor && `, ${e.vendor}`}{e.payment_method && `, ${method(e.payment_method)}`}</span></span><span className="font-medium tabular-nums">{rupees(cost(e))}</span></summary><div className="border-t border-line bg-cream p-4">{form(e)}<ActionForm action={voidExpense} confirm="Remove this expense from your reports?" className="mt-4"><input type="hidden" name="id" value={e.id} /><Submit className="link text-sm text-bad">Remove expense</Submit></ActionForm></div></details></li>)}</ul> : <Empty>Nothing recorded in this period.</Empty>}</Panel>
        <div className="space-y-6"><Panel title="Add an expense">{form()}</Panel>{by.length > 0 && <Panel title="By category"><ul className="space-y-3 text-sm">{by.map(([n, v]) => <li key={n}><div className="flex justify-between"><span>{n}</span><span className="tabular-nums">{rupees(v)}</span></div><div className="mt-1 h-1.5 rounded-full bg-sand"><div className="h-full rounded-full bg-gold" style={{ width: `${(v / by[0][1]) * 100}%` }} /></div></li>)}</ul></Panel>}<Panel title="Add a category"><ActionForm action={addExpenseCategory} resetOnOk className="space-y-3"><div className="flex gap-2"><input className="field" name="name" required aria-label="Category name" /><Submit className="btn-plain">Add</Submit></div></ActionForm></Panel></div>
      </div></>
  );
}
