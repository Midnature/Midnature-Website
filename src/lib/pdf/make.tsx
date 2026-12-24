import { pdf, type DocumentProps } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import type { ReportData, ReportKey, Table } from "@/lib/reports/tables";
import type { Doc } from "@/lib/types";
import { DocumentsPdf } from "./documents";
import { labelsPdf, packingPdf, type PackOrder, type Sender } from "./fulfilment";

/* PDFs and spreadsheets are drawn in the browser. The server only checks who is asking and sends the figures,
   which keeps it fast and inside Cloudflare's free processing limit. */
export type FileSpec =
  | { make: "documents"; name: string; docs: Doc[]; thermal: boolean }
  | { make: "labels" | "packing"; name: string; orders: PackOrder[]; sender: Sender }
  | { make: "table"; title: string; period: string; table: Table; format: "xlsx" | "csv" }
  | { make: "report"; report: ReportKey; data: ReportData; from: string; to: string; format: string };

export const pdfBlob = (doc: ReactElement<DocumentProps>) => pdf(doc).toBlob();
const tidy = (name: string) => name.replace(/[^\w.-]+/g, "-");

export async function makeFile(url: string): Promise<{ blob: Blob; name: string }> {
  const r = await fetch(url, { headers: { accept: "application/json" } });
  if (!r.ok || !r.headers.get("content-type")?.includes("json")) throw new Error(r.redirected ? "Sign in again, then try once more" : (await r.text()).slice(0, 200) || "That couldn't be made");
  const f = (await r.json()) as FileSpec;
  if (f.make === "documents") return { blob: await pdfBlob(<DocumentsPdf docs={f.docs} thermal={f.thermal} />), name: `${tidy(f.name)}.pdf` };
  if (f.make === "table") {
    const { toCsv, toXlsx } = await import("@/lib/reports/render"), name = `MIDNATURE-${tidy(f.title)}.${f.format}`;
    return f.format === "csv" ? { blob: new Blob([toCsv([f.table])], { type: "text/csv;charset=utf-8" }), name } : { blob: new Blob([await toXlsx([f.table], f.title, f.period)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name };
  }
  if (f.make === "report") return (await import("@/lib/reports/render")).reportFile(f.report, f.data, f.from, f.to, f.format);
  return { blob: await pdfBlob(f.make === "labels" ? labelsPdf(f.orders, f.sender) : packingPdf(f.orders, f.sender)), name: `${tidy(f.name)}.pdf` };
}
