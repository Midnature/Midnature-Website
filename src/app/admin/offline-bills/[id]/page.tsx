import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { updateOfflineBill } from "../../actions";
import { PrintButton } from "@/components/admin/print";
import { FileLink } from "@/components/file-link";
import { ActionForm, Field, Submit } from "@/components/form";
import Link from "@/components/link";
import { Badge, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime, method, rupees } from "@/lib/format";
import type { OfflineBill } from "@/lib/offline";

export const metadata = { title: "Offline bill" };
export default async function Bill({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase: db } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [{ data }, { data: next }] = await Promise.all([db.from("offline_bills").select("*").eq("id", id).maybeSingle(), db.from("offline_bills").select("id, number").eq("replaces", id).maybeSingle()]);
  if (!data) notFound();
  const b = data as OfflineBill, d = b.data, a = d.buyer, on = b.status === "issued", url = `/admin/print/offline?ids=${b.id}`;
  const row = (k: string, v: string, big = false) => <div className={`flex justify-between py-1 ${big ? "mt-1 border-t border-line pt-2 font-semibold" : ""}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
  return (
    <>
      <PageHead title={b.number} back={{ href: "/admin/offline-bills", label: "Offline bills" }}>{on ? <Badge value={b.payment_status} /> : <Badge value="cancelled" />}</PageHead>
      {!on && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">Cancelled: {b.cancel_reason}. {next && <Link className="link" href={`/admin/offline-bills/${next.id}`}>Open {next.number}</Link>}</p>}
      <div className="mb-6 flex flex-wrap gap-2"><PrintButton url={url}>Print bill</PrintButton><PrintButton url={`${url}&size=thermal`}>Print 80 mm bill</PrintButton><FileLink href={url}><Download aria-hidden size={16} />Download bill</FileLink>{on && <Link className="btn-plain" href={`/admin/offline-bills/new?correct=${b.id}`}>Correct this bill</Link>}<Link className="btn-plain" href={`/admin/offline-bills/new?like=${b.id}`}>Make another like it</Link></div>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={d.title}><p className="mb-3 text-sm text-muted">{dateTime(b.issued_at)}</p><ul className="divide-y divide-line text-sm">{d.lines?.map((l, i) => <li key={i} className="flex justify-between gap-4 py-3"><span>{l.quantity} × {l.name}{l.label && `, ${l.label}`}<span className="block text-muted">{rupees(l.unit)} each{d.gst && `, GST ${l.rate}%`}</span></span><span className="tabular-nums">{rupees((l.unit ?? 0) * l.quantity)}</span></li>)}</ul>
          <dl className="border-t border-line pt-3 text-sm">{row("Items", rupees(d.subtotal))}{!!d.discount && row("Discount", "-" + rupees(d.discount))}{d.gst && row(d.gst_included ? "GST included" : "GST", rupees(d.tax))}{row("Total", rupees(b.total_paise), true)}</dl>{b.note && <p className="mt-3 text-sm">Note: {b.note}</p>}</Panel>
        <div className="space-y-6"><Panel title="Customer"><address className="text-sm leading-relaxed not-italic"><strong>{b.customer_name}</strong>{a.business && <><br />{a.business}</>}{[a.line1, a.line2, a.city, a.state, a.pincode].some(Boolean) && <><br />{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</>}{b.customer_phone && <><br /><a className="link" href={`tel:${b.customer_phone}`}>{b.customer_phone}</a></>}{b.customer_email && <><br />{b.customer_email}</>}{a.gstin && <><br />GSTIN {a.gstin}</>}</address></Panel>
          <Panel title="Payment"><p className="text-sm">{b.payment_status === "paid" ? `Paid by ${method(b.payment_method)}` : `Not paid yet (${method(b.payment_method)})`}{b.payment_reference && `, ${b.payment_reference}`}</p>
            {on && (b.payment_status === "unpaid" ? <ActionForm action={updateOfflineBill} className="mt-4 space-y-3"><input type="hidden" name="id" value={b.id} /><div className="grid grid-cols-2 gap-3"><Field label="Paid by"><select className="field" name="method" defaultValue={b.payment_method}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></Field><Field label="Reference"><input className="field" name="text" maxLength={80} /></Field></div><Submit name="do" value="paid">Mark as paid</Submit></ActionForm> : <ActionForm action={updateOfflineBill} className="mt-2"><input type="hidden" name="id" value={b.id} /><Submit className="link text-sm" name="do" value="unpaid">Mark as not paid</Submit></ActionForm>)}</Panel>
          {on && <Panel title="Cancel bill"><ActionForm action={updateOfflineBill} confirm="Cancel this bill? Its number stays used and it can't be brought back."><input type="hidden" name="id" value={b.id} /><Field label="Reason"><input className="field" name="text" required minLength={3} maxLength={300} /></Field><Submit className="btn-danger" name="do" value="cancel">Cancel bill</Submit></ActionForm></Panel>}</div>
      </div>
    </>
  );
}
