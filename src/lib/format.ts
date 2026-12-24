/** Paise to ₹1,23,456.50. Whole rupees drop the .00 unless `exact`. */
export function rupees(paise: number | null | undefined, exact = false) {
  const p = Number(paise ?? 0);
  const digits = exact || p % 100 !== 0 ? 2 : 0;
  return (p < 0 ? "-" : "") + "₹" + (Math.abs(p) / 100).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** "549.50" to 54950, without floating point. Null when it isn't an amount. */
export function toPaise(input: unknown): number | null {
  const m = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(input ?? "").trim().replace(/[₹,\s]/g, ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
export const fromPaise = (p: number | null | undefined) => (p == null ? "" : p % 100 ? (p / 100).toFixed(2) : String(p / 100));

const IST = "Asia/Kolkata";
export const date = (v: string | Date | null | undefined) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }) : "";
export const dateTime = (v: string | Date | null | undefined) =>
  v ? new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: IST }) : "";
export const monthName = (v: string) => new Date(v + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** Today in India as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: IST });

export const label = (s: string) => {
  const t = s.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const METHODS: Record<string, string> = { razorpay: "Razorpay", cod: "Cash on delivery", cash: "Cash", upi: "UPI", bank_transfer: "Bank transfer", card: "Card", other: "Other", unpaid: "Not paid yet", none: "No payment" };
export const method = (m: string | null | undefined) => (m ? METHODS[m] ?? label(m) : "");

export const minutesAgo = (n: number) => new Date(Date.now() - n * 60e3).toISOString();
