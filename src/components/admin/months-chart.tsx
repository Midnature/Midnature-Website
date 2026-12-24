"use client";
import { useState } from "react";
import { monthName, rupees } from "@/lib/format";
import type { Summary } from "@/lib/types";

const SALES = "#bd7600", PROFIT = "#2c6fb0";
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 2, 2.5, 5, 10].map((n) => n * p).find((n) => n >= v) ?? v; };
const short = (p: number) => { const r = Math.abs(p) / 100; return (p < 0 ? "-" : "") + "₹" + (r >= 1e7 ? +(r / 1e7).toFixed(1) + " Cr" : r >= 1e5 ? +(r / 1e5).toFixed(1) + " L" : r >= 1e3 ? +(r / 1e3).toFixed(1) + "k" : Math.round(r)); };

export function MonthsChart({ months }: { months: Summary[] }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 760, H = 250, L = 56, B = 26, T = 8;
  const hi = Math.max(0, ...months.flatMap((m) => [m.net_sales, m.net_profit]));
  const lo = Math.min(0, ...months.map((m) => Math.min(m.net_profit, m.net_sales)));
  if (hi === 0 && lo === 0) return <p className="py-12 text-center text-sm text-muted">Your monthly sales and profit will build up here after the first invoice.</p>;
  const step = nice(Math.max(hi, -lo) / 4), top = Math.ceil(hi / step) * step, bot = Math.floor(lo / step) * step;
  const y = (v: number) => T + ((top - v) / (top - bot)) * (H - T - B);
  const slot = (W - L) / months.length, bw = Math.min(20, slot * 0.32);
  const ticks: number[] = []; for (let v = bot; v <= top + 1; v += step) ticks.push(v);
  const bar = (x: number, v: number, c: string) => { const a = y(0), b = y(v), r = Math.min(4, Math.abs(a - b)), s = v < 0 ? -1 : 1; return v === 0 ? null : <path d={`M${x} ${a}V${b + r * s}Q${x} ${b} ${x + r} ${b}H${x + bw - r}Q${x + bw} ${b} ${x + bw} ${b + r * s}V${a}Z`} fill={c} />; };
  const m = at === null ? null : months[at];
  return (
    <div>
      <div className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-3 text-sm"><div className="flex gap-5">{[[SALES, "Net sales"], [PROFIT, "Net profit"]].map(([c, n]) => <span key={n} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: c }} />{n}</span>)}</div>
        <p aria-live="polite" className="tabular-nums">{m ? <><strong>{monthName(m.from)}</strong>: sales {rupees(m.net_sales)}, profit {rupees(m.net_profit)}</> : <span className="text-muted">Point at a month for its figures</span>}</p></div>
      <div className="overflow-x-auto"><svg viewBox={`0 0 ${W} ${H}`} className="min-w-[36rem]" role="group" aria-label="Net sales and net profit by month. The same figures are in the table below." onMouseLeave={() => setAt(null)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#54695f" : "#e2ddd0"} /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#54695f">{short(t)}</text></g>)}
        {months.map((d, i) => { const x = L + slot * i + slot / 2; return <g key={d.from}>{at === i && <rect x={L + slot * i} y={T} width={slot} height={H - T - B} fill="#f3e8cf" opacity=".6" />}{bar(x - bw - 1, d.net_sales, SALES)}{bar(x + 1, d.net_profit, PROFIT)}<text x={x} y={H - 8} textAnchor="middle" fontSize="11" fill="#54695f">{monthName(d.from).slice(0, 3)}</text><rect x={L + slot * i} y={0} width={slot} height={H} fill="transparent" tabIndex={0} role="button" aria-label={`${monthName(d.from)}: net sales ${rupees(d.net_sales)}, net profit ${rupees(d.net_profit)}`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} /></g>; })}
      </svg></div>
      <details className="mt-3 text-sm"><summary className="link">Show as a table</summary><div className="overflow-x-auto"><table className="table-x mt-2"><thead><tr><th>Month</th><th className="num">Net sales</th><th className="num">Gross profit</th><th className="num">Expenses</th><th className="num">Net profit</th></tr></thead><tbody>{months.map((d) => <tr key={d.from}><td>{monthName(d.from)}</td><td className="num">{rupees(d.net_sales)}</td><td className="num">{rupees(d.gross_profit)}</td><td className="num">{rupees(d.expenses)}</td><td className="num">{rupees(d.net_profit)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
