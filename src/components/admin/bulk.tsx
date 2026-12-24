"use client";
import { useRef, useState, type ReactNode } from "react";
import { printPdf } from "./print";

const KINDS = [["packing", "packing slips"], ["label", "shipping labels"], ["invoice", "invoices (A4)"], ["invoice&size=thermal", "bills (80 mm)"]];

/** Tick orders in the table inside, then print them together. */
export function BulkBar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState("");
  const boxes = () => [...ref.current!.querySelectorAll<HTMLInputElement>('input[name="ids"]')];
  const count = () => setN(boxes().filter((b) => b.checked).length);
  return (
    <div ref={ref} onChange={count}>
      <div className="mb-3 flex min-h-10 flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn-plain" onClick={() => { const all = boxes(), on = !all.every((b) => b.checked); all.forEach((b) => (b.checked = on)); count(); }}>Select all</button>
        <span className="mx-1 text-muted">{n} selected</span>
        {KINDS.map(([k, name]) => <button key={k} type="button" className="btn-plain" disabled={!n} onClick={async () => { setMsg("Preparing…"); try { await printPdf(`/admin/print/orders?type=${k}&ids=${boxes().filter((b) => b.checked).map((b) => b.value).join(",")}`); setMsg(""); } catch (e) { setMsg((e as Error).message); } }}>Print {name}</button>)}
        <span role="status" className="text-warn">{msg}</span>
      </div>
      {children}
    </div>
  );
}
