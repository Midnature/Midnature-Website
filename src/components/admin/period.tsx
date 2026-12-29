"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useGo } from "@/components/going";
import { useState } from "react";
import { PRESETS } from "@/lib/dates";

export function Period({ period, from, to }: { period: string; from: string; to: string }) {
  const { go: open } = useGo(), path = usePathname(), q = useSearchParams();
  const [custom, setCustom] = useState(period === "custom");
  const go = (v: Record<string, string>) => { const n = new URLSearchParams(q); Object.entries(v).forEach(([k, x]) => n.set(k, x)); open(`${path}?${n}`); };
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); go({ period: "custom", from: String(f.get("from")), to: String(f.get("to")) }); }}>
      <select aria-label="Period" className="field w-auto!" value={custom ? "custom" : period} onChange={(e) => { if (e.target.value === "custom") setCustom(true); else { setCustom(false); go({ period: e.target.value, from: "", to: "" }); } }}>{PRESETS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      {custom && <><input aria-label="From" className="field w-auto!" type="date" name="from" defaultValue={from} required /><input aria-label="To" className="field w-auto!" type="date" name="to" defaultValue={to} required /><button className="btn-plain">Show</button></>}
    </form>
  );
}
