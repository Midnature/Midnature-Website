"use client";
import { FileLink } from "@/components/file-link";
import { useState } from "react";
import { PrintButton } from "./print";
import { PRESETS } from "@/lib/dates";

const DOCS = [["invoice", "Customer invoices"], ["credit_note", "Credit notes"], ["receipt", "Payment receipts"]];
const REPORTS = [["statement", "Monthly financial statement"], ["profit", "Profit and loss"], ["sales", "Sales report"], ["gst", "GST report"], ["expenses", "Expense report"], ["orders", "Order list"], ["inventory", "Inventory report"], ["customers", "Customer list"]];
export function PrintDesk({ today }: { today: string }) {
  const [p, setP] = useState({ period: "month", from: today.slice(0, 8) + "01", to: today });
  const q = new URLSearchParams(p).toString();
  const card = (name: string, buttons: React.ReactNode) => <li key={name} className="panel flex flex-wrap items-center justify-between gap-3 p-4"><span className="font-medium">{name}</span><span className="flex flex-wrap gap-2">{buttons}</span></li>;
  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2"><select aria-label="Period" className="field w-auto!" value={p.period} onChange={(e) => setP({ ...p, period: e.target.value })}>{PRESETS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>{p.period === "custom" && <><input aria-label="From" type="date" className="field w-auto!" value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} /><input aria-label="To" type="date" className="field w-auto!" value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} /></>}</div>
      <div className="grid gap-8 xl:grid-cols-2">
        <section><h2 className="mb-3 font-semibold">Bills and documents</h2><ul className="space-y-3">{DOCS.map(([k, n]) => card(n, <><PrintButton url={`/admin/print/documents?kind=${k}&${q}`}>A4</PrintButton><PrintButton url={`/admin/print/documents?kind=${k}&size=thermal&${q}`}>80 mm</PrintButton></>))}</ul><p className="mt-4 text-sm text-muted">Packing slips and shipping labels: tick orders on the Orders page and print them together.</p></section>
        <section><h2 className="mb-3 font-semibold">Reports</h2><ul className="space-y-3">{REPORTS.map(([k, n]) => card(n, <><PrintButton url={`/admin/reports/download?report=${k}&format=pdf&${q}`}>A4</PrintButton><FileLink className="btn-plain" href={`/admin/reports/download?report=${k}&format=pdf&download=1&${q}`}>PDF</FileLink></>))}</ul></section>
      </div>
    </>
  );
}
