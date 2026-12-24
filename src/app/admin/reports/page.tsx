import { FileLink } from "@/components/file-link";
import { makeMonthlyReport } from "../actions";
import { Period } from "@/components/admin/period";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { date, dateTime, monthName, rupees, today } from "@/lib/format";
import { must } from "@/lib/must";
import { REPORTS, profitTable } from "@/lib/reports/tables";
import type { Summary } from "@/lib/types";

export const metadata = { title: "Reports" };
export default async function Reports({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const r = range(await searchParams);
  const { supabase: db } = await requireAdmin();
  const [rep, saved] = await Promise.all([db.rpc("admin_report", { p_from: r.from, p_to: r.to, p_sections: ["summary"] }).then(must), db.from("monthly_reports").select("month, generated_at, net:data->summary->net_profit, sales:data->summary->net_sales").order("month", { ascending: false }).then(must)]);
  const pl = profitTable((rep as { summary: Summary }).summary);
  const q = new URLSearchParams(r).toString();
  const [y, m] = today().split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const files = (base: string) => (["xlsx", "csv", "pdf"] as const).map((x) => <FileLink key={x} className="btn-plain px-3!" href={`${base}&format=${x}`}>{x === "xlsx" ? "Excel" : x.toUpperCase()}</FileLink>);
  return (
    <>
      <PageHead title="Reports"><Period {...r} /></PageHead>
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel title={`Downloads, ${date(r.from)} to ${date(r.to)}`} flush><ul className="divide-y divide-line">{(Object.entries(REPORTS) as [string, { title: string; about: string }][]).reverse().map(([k, v]) => <li key={k} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><p className="font-medium">{v.title}</p><p className="text-sm text-muted">{v.about}</p></div><div className="flex gap-2">{files(`/admin/reports/download?report=${k}&${q}`)}</div></li>)}</ul></Panel>
        <div className="space-y-6">
          <Panel title="Profit and loss" flush><table className="table-x"><tbody>{pl.rows.map((x) => { const b = /^(Net sales|Gross profit|Net profit)$/.test(String(x.line)); return <tr key={x.line} className={b ? "bg-gold-wash/50 font-semibold" : ""}><td>{x.line}</td><td className={`num ${Number(x.amount) < 0 && b ? "text-bad" : ""}`}>{rupees(Number(x.amount), true)}</td></tr>; })}</tbody></table><p className={`px-4 py-3 text-xs ${pl.note!.includes("WARNING") ? "text-bad" : "text-muted"}`}>{pl.note}</p></Panel>
          <Panel title="Saved months" flush>
            <p className="px-4 pt-4 text-sm text-muted">Each finished month is saved automatically on the 1st. Saved figures stay as they were, even if you add an old expense later. Save it again to update it.</p>
            <ActionForm action={makeMonthlyReport} className="flex flex-wrap items-center gap-2 p-4"><input className="field w-auto!" type="month" name="month" aria-label="Month" max={last} defaultValue={last} required /><Submit className="btn-plain">Save this month</Submit></ActionForm>
            {saved.length ? <ul className="divide-y divide-line border-t border-line">{saved.map((s) => <li key={s.month} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><div><p className="font-medium">{monthName(s.month)}</p><p className="text-muted">Net profit {rupees(Number(s.net))}, saved {dateTime(s.generated_at)}</p></div><div className="flex gap-2">{files(`/admin/reports/download?report=full&month=${s.month}`)}</div></li>)}</ul> : <Empty>No months saved yet.</Empty>}
          </Panel>
        </div>
      </div>
    </>
  );
}
