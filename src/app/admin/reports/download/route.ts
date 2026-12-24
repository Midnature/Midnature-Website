import { requireAdmin } from "@/lib/auth";
import { range } from "@/lib/dates";
import { must } from "@/lib/must";
import { reportResponse } from "@/lib/reports/render";
import { REPORTS, isReport, type ReportData } from "@/lib/reports/tables";

export const maxDuration = 60;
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
    return reportResponse(report, d, d.summary!.from, d.summary!.to, format, true);
  }
  const { from, to } = range(Object.fromEntries(q));
  const data = must(await db.rpc("admin_report", { p_from: from, p_to: to, p_sections: REPORTS[report].sections })) as ReportData;
  return reportResponse(report, data, from, to, format, q.has("download"));
}
