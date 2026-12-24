import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { must } from "@/lib/must";
import type { FileSpec } from "@/lib/pdf/make";
import { REPORTS, isReport, type ReportData } from "@/lib/reports/tables";

const NO_STORE = { headers: { "cache-control": "private, no-store" } };
/** The figures for one report. The browser turns them into Excel, CSV or PDF. */
export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = new URL(request.url).searchParams;
  const report = q.get("report") ?? "full", format = q.get("format") ?? "xlsx";
  if (!isReport(report) || !["xlsx", "csv", "pdf"].includes(format)) return new Response("Unknown report", { status: 400 });
  const month = q.get("month");
  if (month) { // a saved month: the figures as they were frozen
    if (!/^\d{4}-\d\d-01$/.test(month)) return new Response("Unknown month", { status: 400 });
    const { data } = await db.from("monthly_reports").select("data").eq("month", month).maybeSingle();
    if (!data) return new Response("That month hasn't been saved", { status: 404 });
    const d = data.data as ReportData;
    return Response.json({ make: "report", report, data: d, from: d.summary!.from, to: d.summary!.to, format } satisfies FileSpec, NO_STORE);
  }
  const { from, to } = range(Object.fromEntries(q));
  const data = must(await db.rpc("admin_report", { p_from: from, p_to: to, p_sections: REPORTS[report].sections })) as ReportData;
  return Response.json({ make: "report", report, data, from, to, format } satisfies FileSpec, NO_STORE);
}
