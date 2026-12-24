import { label, method, monthName } from "@/lib/format";
import type { Summary } from "@/lib/types";

/** One definition per sheet. Excel, CSV, PDF and the on-screen view are all drawn from these. */
export type Column = { key: string; head: string; type?: "money" | "int" | "percent"; width?: number; sum?: boolean };
export type Table = { name: string; note?: string; columns: Column[]; rows: Record<string, string | number | null>[] };
type Rows = Record<string, string | number | boolean | null>[];
export type ReportData = {
  summary?: Summary; days?: Rows; products?: Rows; documents?: Rows; orders?: Rows; expenses?: Rows; inventory?: Rows; customers?: Rows;
  gst?: { by_rate: Rows; by_hsn: Rows; by_state: Rows; non_gst_sales: number };
};

const m = (key: string, head: string, sum = true): Column => ({ key, head, type: "money", width: 15, sum });
const n = (key: string, head: string, sum = true): Column => ({ key, head, type: "int", width: 11, sum });
const t = (key: string, head: string, width = 18): Column => ({ key, head, width });
const yes = (v: unknown) => (v ? "Yes" : "No");
const clean = (rows: Rows | undefined, map: (r: Rows[number]) => object = () => ({})) => (rows ?? []).map((r) => ({ ...r, ...map(r) })) as Table["rows"];

export function profitTable(x: Summary): Table {
  const row = (line: string, amount: number) => ({ line, amount });
  return {
    name: "Profit and loss",
    note:
      `Sales are counted on the invoice date and refunds on the credit note date. Discounts of ${(x.discounts / 100).toFixed(2)} are already taken off. Stock you buy counts as a cost when it sells.` +
      (x.units_without_cost > 0 ? ` WARNING: ${x.units_without_cost} units sold have no purchase cost recorded, so profit is overstated.` : ""),
    columns: [t("line", "Line", 46), m("amount", "Amount", false)],
    rows: [
      row("Invoiced to customers", x.invoiced),
      row("Less GST on those invoices", -x.invoiced_tax),
      row("Less credit notes, before GST", -(x.credited - x.credited_tax)),
      row("Net sales", x.net_sales),
      row("Less cost of goods sold", -x.cogs),
      row("Gross profit", x.gross_profit),
      row("Less damaged and lost stock", -x.stock_losses),
      row("Less payment gateway fees", -x.gateway_fees),
      row("Less recorded expenses", -x.expenses),
      row("Net profit", x.net_profit),
    ],
  };
}

function activityTable(x: Summary): Table {
  return {
    name: "Activity",
    columns: [t("line", "Orders placed in this period", 46), n("value", "Count", false)],
    rows: [["Orders placed", x.orders], ["Waiting to ship", x.orders_pending], ["Shipped", x.orders_shipped], ["Delivered", x.orders_completed], ["Cancelled", x.orders_cancelled],
      ["Invoices issued", x.invoices], ["Credit notes issued", x.credit_notes]].map(([line, value]) => ({ line, value })),
  };
}
const cashTable = (x: Summary): Table => ({
  name: "Money in and out",
  columns: [t("line", "Line", 46), m("amount", "Amount", false)],
  rows: [{ line: "Payments received", amount: x.payments_received }, { line: "Refunds paid", amount: -x.refunds_paid }],
});

const make = {
  days: (d: ReportData): Table => ({ name: "Sales by day", columns: [t("day", "Date", 13), n("invoices", "Invoices"), m("invoiced", "Invoiced"), m("credited", "Credited"), m("tax", "GST"), m("net_sales", "Net sales")], rows: clean(d.days) }),
  products: (d: ReportData): Table => ({ name: "Sales by product", note: "Units and amounts are after returns.", columns: [t("name", "Product", 34), t("label", "Size", 14), n("units", "Units"), m("sales", "Sales before GST"), m("tax", "GST"), m("total", "Total")], rows: clean(d.products) }),
  orders: (d: ReportData): Table => ({
    name: "Orders",
    columns: [t("order_number", "Order", 18), t("date", "Date", 12), t("status", "Status", 12), t("customer", "Customer", 22), t("email", "Email", 26), t("phone", "Phone", 13), t("city", "City", 14), t("state", "State", 16), t("pincode", "PIN", 9), t("items", "Items", 44),
      t("payment_method", "Payment", 16), t("payment_status", "Paid", 14), t("coupon", "Coupon", 12), m("subtotal", "Items total"), m("discount", "Discount"), m("delivery", "Delivery"), m("tax", "GST"), m("total", "Total"), m("refunded", "Refunded"), t("courier", "Courier", 14), t("tracking", "Tracking", 18)],
    rows: clean(d.orders, (r) => ({ status: label(String(r.status)), payment_method: method(String(r.payment_method)), payment_status: label(String(r.payment_status)) })),
  }),
  documents: (d: ReportData): Table => ({
    name: "Invoice register", note: "Cancelled invoices are listed for the record and count as zero.",
    columns: [t("number", "Number", 16), t("kind", "Type", 12), t("date", "Date", 12), t("order_number", "Order", 18), t("customer", "Customer", 22), t("gstin", "Customer GSTIN", 18), t("state", "State", 16), t("against", "Against", 16), m("taxable", "Before GST"), m("cgst", "CGST"), m("sgst", "SGST/UTGST"), m("igst", "IGST"), m("total", "Total"), t("status", "Status", 11)],
    rows: clean(d.documents, (r) => {
      const sign = r.status === "cancelled" ? 0 : r.kind === "credit_note" ? -1 : 1;
      return { kind: label(String(r.kind)), status: label(String(r.status)), ...Object.fromEntries(["taxable", "cgst", "sgst", "igst", "total"].map((k) => [k, Number(r[k]) * sign || 0])) };
    }),
  }),
  expenses: (d: ReportData): Table => ({ name: "Expenses", columns: [t("date", "Date", 12), t("category", "Category", 22), t("description", "Description", 32), t("vendor", "Paid to", 20), m("amount", "Paid"), m("claimable_gst", "GST to claim"), m("cost", "Cost"), t("payment_method", "Method", 14), t("reference", "Reference", 16)], rows: clean(d.expenses, (r) => ({ payment_method: method(r.payment_method as string) })) }),
  inventory: (d: ReportData): Table => ({
    name: "Inventory", note: "Stock as it was when this report was made. Value is units in stock at average purchase cost.",
    columns: [t("product", "Product", 32), t("size", "Size", 14), t("sku", "SKU", 16), n("stock", "In stock"), n("reserved", "Held"), n("available", "Available"), n("damaged", "Damaged"), n("unavailable", "Set aside"), n("low_stock_at", "Alert at", false), t("low", "Low", 8), m("avg_cost", "Average cost", false), m("value", "Value")],
    rows: clean(d.inventory, (r) => ({ low: yes(r.low) })),
  }),
  customers: (d: ReportData): Table => ({
    name: "Customers", note: "Spent is money received less refunds, over all time.",
    columns: [t("name", "Name", 24), t("email", "Email", 28), t("phone", "Phone", 13), t("city", "City", 14), t("state", "State", 16), t("has_account", "Account", 9), n("orders", "Orders"), t("repeat", "Repeat", 9), m("spent", "Spent"), m("refunded", "Refunded"), t("first_order", "First order", 12), t("last_order", "Last order", 12)],
    rows: clean(d.customers, (r) => ({ has_account: yes(r.has_account), repeat: yes(r.repeat) })),
  }),
};

function gstTables(d: ReportData): Table[] {
  const g = d.gst!;
  const tax = [m("taxable", "Taxable value"), m("cgst", "CGST"), m("sgst", "SGST/UTGST"), m("igst", "IGST")];
  const pct: Column = { key: "rate", head: "Rate", type: "percent", width: 9 };
  return [
    { name: "GST by rate", note: `For reconciliation with your accountant. This is not a filed return. Sales made without GST in this period: ${(g.non_gst_sales / 100).toFixed(2)}.`, columns: [pct, ...tax, m("total", "Total")], rows: clean(g.by_rate) },
    { name: "GST by HSN", columns: [t("hsn", "HSN", 12), pct, n("units", "Units"), ...tax, m("total", "Total")], rows: clean(g.by_hsn) },
    { name: "GST by state", columns: [t("state", "Place of supply", 24), t("state_code", "Code", 8), t("business", "Business buyer", 15), pct, ...tax, m("total", "Total")], rows: clean(g.by_state, (r) => ({ business: yes(r.business) })) },
  ];
}

export const REPORTS = {
  sales: { title: "Sales report", about: "Sales by day and by product", sections: ["summary", "days", "products"], tables: (d: ReportData) => [make.days(d), make.products(d), activityTable(d.summary!)] },
  profit: { title: "Profit and loss", about: "Sales, product costs, losses, fees and expenses", sections: ["summary"], tables: (d: ReportData) => [profitTable(d.summary!), cashTable(d.summary!)] },
  gst: { title: "GST report", about: "By rate, HSN and state, with the invoice register", sections: ["gst", "documents"], tables: (d: ReportData) => [...gstTables(d), make.documents(d)] },
  orders: { title: "Order report", about: "Every order with address and payment", sections: ["orders"], tables: (d: ReportData) => [make.orders(d)] },
  expenses: { title: "Expense report", about: "Everything you've recorded spending", sections: ["expenses"], tables: (d: ReportData) => [make.expenses(d)] },
  inventory: { title: "Inventory report", about: "Stock now, by product and size", sections: ["inventory"], tables: (d: ReportData) => [make.inventory(d)] },
  customers: { title: "Customer report", about: "Contact details, orders and spending", sections: ["customers"], tables: (d: ReportData) => [make.customers(d)] },
  statement: { title: "Financial statement", about: "Profit and loss, cash, sales and expenses", sections: ["summary", "days", "products", "expenses"], tables: (d: ReportData) => [profitTable(d.summary!), cashTable(d.summary!), make.days(d), make.products(d), make.expenses(d)] },
  full: {
    title: "Complete report", about: "Every sheet in one workbook", sections: ["summary", "days", "products", "gst", "documents", "orders", "expenses", "inventory", "customers"],
    tables: (d: ReportData) => [profitTable(d.summary!), cashTable(d.summary!), activityTable(d.summary!), make.days(d), make.products(d), ...gstTables(d), make.documents(d), make.orders(d), make.expenses(d), make.inventory(d), make.customers(d)],
  },
} satisfies Record<string, { title: string; about: string; sections: string[]; tables: (d: ReportData) => Table[] }>;
export type ReportKey = keyof typeof REPORTS;
export const isReport = (k: string): k is ReportKey => Object.hasOwn(REPORTS, k);

export const total = (table: Table, c: Column) => table.rows.reduce((x, r) => x + Number(r[c.key] ?? 0), 0);
export const hasTotals = (table: Table) => table.rows.length > 1 && table.columns.some((c) => c.sum);
export const monthTitle = (d: string) => monthName(d);
