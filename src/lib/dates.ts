import { today } from "@/lib/format";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (s: string, days: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return iso(d); };

export const PRESETS = [["today", "Today"], ["week", "This week"], ["month", "This month"], ["last-month", "Last month"], ["year", "This financial year"], ["last-year", "Last financial year"], ["custom", "Custom dates"]] as const;

/** Turns ?period=&from=&to= into two India-time dates. Weeks start on Monday, years in April. */
export function range(q: { period?: string; from?: string; to?: string }, fallback = "month") {
  const now = today();
  const period = PRESETS.some(([k]) => k === q.period) ? q.period! : fallback;
  const [y, m] = now.split("-").map(Number);
  const fy = m >= 4 ? y : y - 1;
  const ok = (s?: string) => !!s && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
  const dow = (new Date(now + "T00:00:00Z").getUTCDay() + 6) % 7;
  const r: Record<string, [string, string]> = {
    today: [now, now], week: [shift(now, -dow), now], month: [now.slice(0, 8) + "01", now],
    "last-month": [iso(new Date(Date.UTC(y, m - 2, 1))), iso(new Date(Date.UTC(y, m - 1, 0)))],
    year: [`${fy}-04-01`, now], "last-year": [`${fy - 1}-04-01`, `${fy}-03-31`],
    custom: [ok(q.from) ? q.from! : now.slice(0, 8) + "01", ok(q.to) ? q.to! : now],
  };
  const [from, to] = r[period];
  return from <= to ? { period, from, to } : { period, from: to, to: from };
}
