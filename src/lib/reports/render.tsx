import "server-only";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import ExcelJS from "exceljs";
import { date } from "@/lib/format";
import { Brand, INK, pdfResponse, s } from "@/lib/pdf/base";
import { REPORTS, hasTotals, total, type Column, type ReportData, type ReportKey, type Table } from "./tables";

type Cell = string | number | null | undefined;

/** Text starting with = + - @ would run as a formula when opened in Excel. */
const safe = (v: Cell) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? "");
const zero = (n: number) => (Object.is(n, -0) ? 0 : n);
const plain = (v: Cell, c: Column) => (v == null || v === "" ? "" : c.type === "money" ? zero(Number(v) / 100).toFixed(2) : c.type === "percent" ? Number(v) : v);

export function toCsv(tables: Table[]) {
  const q = (v: Cell) => (/[",\n\r]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  const blocks = tables.map((tb) =>
    [
      ...(tables.length > 1 ? [q(tb.name)] : []),
      tb.columns.map((c) => q(c.head)).join(","),
      ...tb.rows.map((r) => tb.columns.map((c) => q(c.type ? plain(r[c.key], c) : safe(r[c.key]))).join(",")),
    ].join("\r\n"),
  );
  return "\uFEFF" + blocks.join("\r\n\r\n") + "\r\n";
}

export async function toXlsx(tables: Table[], title: string, period: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MIDNATURE";
  wb.created = new Date();
  for (const tb of tables) {
    const ws = wb.addWorksheet(tb.name.slice(0, 31), { pageSetup: { paperSize: 9, orientation: tb.columns.length > 7 ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.addRow([`MIDNATURE ${tb.name}`]).font = { bold: true, size: 14 };
    ws.addRow([`${title}, ${period}`]).font = { color: { argb: "FF5D675F" } };
    ws.addRow([tb.note ?? ""]).font = { italic: true, color: { argb: "FF5D675F" } };
    const head = ws.addRow(tb.columns.map((c) => c.head));
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((cell) => (cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF24382B" } }));
    const first = 5;
    for (const r of tb.rows) {
      ws.addRow(tb.columns.map((c) => {
        const v = r[c.key];
        if (v == null || v === "") return null;
        if (c.type === "money") return zero(Number(v) / 100);
        if (c.type === "percent") return Number(v) / 100;
        return c.type === "int" ? Number(v) : v; // typed as text, so Excel never reads it as a formula
      }));
    }
    const last = first + tb.rows.length - 1;
    if (hasTotals(tb)) {
      const row = ws.addRow([]);
      tb.columns.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        if (c.sum) {
          const L = ws.getColumn(i + 1).letter;
          cell.value = { formula: `SUM(${L}${first}:${L}${last})`, result: total(tb, c) / (c.type === "money" ? 100 : 1) };
        } else if (i === 0) cell.value = "Total";
        cell.border = { top: { style: "thin" } };
      });
      row.font = { bold: true };
    }
    tb.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.width ?? 16;
      if (c.type) {
        col.numFmt = c.type === "money" ? '[$₹-4009]#,##0.00;[Red]-[$₹-4009]#,##0.00' : c.type === "percent" ? "0.##%" : "#,##0";
        head.getCell(i + 1).alignment = { horizontal: "right" };
      }
    });
    if (tb.name === "Profit and loss") ws.eachRow((row, i) => { if (i >= first && /^(Net sales|Gross profit|Net profit)$/.test(String(row.getCell(1).value))) row.font = { bold: true }; });
    ws.views = [{ state: "frozen", ySplit: 4 }];
    if (tb.rows.length > 1 && tb.columns.length > 2) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: last, column: tb.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const figure = (v: Cell, c: Column) => {
  if (v == null || v === "") return "";
  if (c.type === "money") return zero(Number(v) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (c.type === "percent") return `${Number(v)}%`;
  return c.type === "int" ? Number(v).toLocaleString("en-IN") : String(v);
};
/** Too wide to read on paper, so the printed order and customer lists leave these to Excel. */
const SCREEN_ONLY: Record<string, string[]> = {
  Orders: ["email", "phone", "pincode", "coupon", "subtotal", "courier", "tracking", "discount", "delivery", "city"],
  Customers: ["has_account", "first_order", "refunded", "city"],
  "Invoice register": ["order_number", "against", "state"],
  Expenses: ["reference", "payment_method"],
  Inventory: ["low_stock_at", "reserved"],
};

function ReportPdf({ tables, title, period }: { tables: Table[]; title: string; period: string }) {
  const wide = tables.some((tb) => tb.columns.length > 7);
  return (
    <Document title={`MIDNATURE ${title}`} author="MIDNATURE">
      <Page size="A4" orientation={wide ? "landscape" : "portrait"} style={[s.page, { fontSize: 8, lineHeight: 1.35 }]}>
        <View style={s.between}>
          <Brand />
          <View style={{ alignItems: "flex-end" }}><Text style={s.title}>{title}</Text><Text>{period}</Text><Text style={s.muted}>Amounts in rupees. Made {date(new Date())}.</Text></View>
        </View>
        {tables.map((tb) => {
          const cols = tb.columns.filter((c) => !SCREEN_ONLY[tb.name]?.includes(c.key));
          const sum = cols.reduce((n, c) => n + (c.width ?? 16), 0);
          const w = (c: Column) => `${((c.width ?? 16) / sum) * 100}%`;
          const Row = ({ get, bold }: { get: (c: Column, i: number) => string; bold?: boolean }) => (
            <View style={[s.row, { paddingVertical: 3.5, borderBottomWidth: 0.5, borderColor: "#dde2dd" }, bold ? s.bold : {}]} wrap={false}>
              {cols.map((c, i) => <Text key={c.key} style={[{ width: w(c), paddingRight: 6, paddingLeft: !c.type && cols[i - 1]?.type ? 8 : 0 }, c.type ? s.right : {}]}>{get(c, i)}</Text>)}
            </View>
          );
          return (
            <View key={tb.name} style={{ marginTop: 18 }}>
              <View wrap={false} minPresenceAhead={60}>
                <Text style={[s.bold, { fontSize: 11, lineHeight: 1.35 }]}>{tb.name}</Text>
                {tb.note && <Text style={[s.muted, { maxWidth: 480 }]}>{tb.note}</Text>}
                <View style={[s.row, s.bold, { marginTop: 6, paddingBottom: 4, borderBottomWidth: 1, borderColor: INK }]}>
                  {cols.map((c, i) => <Text key={c.key} style={[{ width: w(c), paddingRight: 6, paddingLeft: !c.type && cols[i - 1]?.type ? 8 : 0 }, c.type ? s.right : {}]}>{c.head}</Text>)}
                </View>
              </View>
              {tb.rows.length === 0 && <Text style={[s.muted, { paddingVertical: 6 }]}>Nothing recorded in this period.</Text>}
              {tb.rows.map((r, i) => <Row key={i} get={(c) => figure(r[c.key], c)} bold={/^(Net sales|Gross profit|Net profit)$/.test(String(r.line))} />)}
              {hasTotals(tb) && <Row bold get={(c, i) => (c.sum ? figure(total(tb, c), c) : i === 0 ? "Total" : "")} />}
            </View>
          );
        })}
        <Text style={[s.muted, { position: "absolute", bottom: 22, left: 36, right: 36, textAlign: "center" }]} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </Page>
    </Document>
  );
}

export async function reportResponse(key: ReportKey, data: ReportData, from: string, to: string, format: string, download: boolean) {
  const r = REPORTS[key];
  const tables = r.tables(data);
  const period = from === to ? date(from) : `${date(from)} to ${date(to)}`;
  const name = `MIDNATURE-${key}-${from}${from === to ? "" : `-to-${to}`}`;
  if (format === "pdf") return pdfResponse(<ReportPdf tables={tables} title={r.title} period={period} />, name, download);
  const csv = format === "csv";
  return new Response(csv ? toCsv(tables) : new Uint8Array(await toXlsx(tables, r.title, period)), {
    headers: {
      "content-type": csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${name}.${csv ? "csv" : "xlsx"}"`,
      "cache-control": "private, no-store",
    },
  });
}
