import type { Doc, DocData } from "@/lib/types";

export type OfflineBill = { id: string; number: string; status: "issued" | "cancelled"; customer_name: string; customer_phone: string | null; customer_email: string | null; payment_method: string; payment_status: "paid" | "unpaid"; payment_reference: string | null; gst_applied: boolean; tax_paise: number; total_paise: number; note: string | null; replaces: string | null; cancel_reason: string | null; issued_at: string; data: DocData };
/** An offline bill in the shape the bill printer knows. */
export const asDoc = (b: OfflineBill): Doc => ({ id: b.id, kind: "invoice", number: b.number, order_id: "", status: b.status, cancel_reason: b.cancel_reason, issued_at: b.issued_at, total_paise: b.total_paise, data: { ...b.data, payment_method: b.payment_status === "unpaid" ? "unpaid" : b.payment_method, reference: b.payment_reference } });

export type BillLine = { key: string; name: string; label: string; hsn: string; quantity: string; price: string; rate: string };
/** The same arithmetic as the database, to show totals while typing. The database's answer is the one that is saved. */
export function previewTotals(lines: { quantity: number; unit: number; rate: number }[], o: { gst: boolean; included: boolean; interstate: boolean; discount: number }) {
  const subtotal = lines.reduce((n, l) => n + l.quantity * l.unit, 0), discount = Math.min(o.discount, subtotal);
  let run = 0, given = 0, tax = 0, total = 0;
  for (const l of lines) {
    run += l.quantity * l.unit;
    const d = subtotal ? Math.round((discount * run) / subtotal) - given : 0; given += d;
    const net = l.quantity * l.unit - d, r = o.gst ? l.rate : 0;
    const t = !r ? 0 : o.included ? (o.interstate ? Math.round((net * r) / (100 + r)) : 2 * Math.round((net * r) / (200 + 2 * r))) : o.interstate ? Math.round((net * r) / 100) : 2 * Math.round((net * r) / 200);
    tax += t; total += net + (o.included ? 0 : t);
  }
  return { subtotal, discount, tax, total };
}
