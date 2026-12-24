import Link from "@/components/link";
import { Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime, label } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Activity log" };
const WORDS: Record<string, string> = { insert: "Added", update: "Changed", delete: "Deleted", backup: "Started", restore: "Restored from", download: "Downloaded from" };
const show = (v: unknown) => { const t = v === null || v === undefined ? "empty" : typeof v === "object" ? JSON.stringify(v) : String(v); return t.length > 70 ? t.slice(0, 70) + "…" : t; };
export default async function Activity({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  const s = await searchParams, page = Math.max(1, Number(s.page) || 1);
  const { supabase: db } = await requireAdmin();
  let q = db.from("audit_log").select("*").order("id", { ascending: false }).range((page - 1) * 60, page * 60);
  if (s.entity) q = q.eq("entity", s.entity);
  const rows = must(await q) as { id: number; at: string; actor_email: string; action: string; entity: string; changes: Record<string, unknown> }[];
  const link = (p: number) => `?${new URLSearchParams({ entity: s.entity ?? "", page: String(p) })}`;
  return <><PageHead title="Activity log" /><form className="mb-4 flex gap-2"><select className="field w-auto!" name="entity" defaultValue={s.entity} aria-label="Show"><option value="">Everything</option>{["orders", "documents", "payments", "refunds", "products", "product_variants", "coupons", "expenses", "business_settings", "store_settings", "announcements", "club_plans", "admin_users", "backups"].map((e) => <option key={e} value={e}>{label(e)}</option>)}</select><button className="btn-plain">Show</button></form>
    <div className="panel overflow-x-auto">{rows.length ? <table className="table-x"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>{rows.slice(0, 60).map((r) => <tr key={r.id}><td className="whitespace-nowrap">{dateTime(r.at)}</td><td>{r.actor_email}</td><td>{WORDS[r.action]} {label(r.entity).toLowerCase()}</td><td>{r.action === "update" ? <ul>{Object.entries(r.changes).map(([k, v]) => <li key={k}><span className="text-muted">{label(k)}:</span> {show((v as { from: unknown }).from)} to {show((v as { to: unknown }).to)}</li>)}</ul> : show(r.changes?.name ?? r.changes?.number ?? r.changes?.code ?? r.changes?.label ?? r.changes?.description ?? r.changes?.amount_paise ?? "")}</td></tr>)}</tbody></table> : <Empty>Nothing recorded yet.</Empty>}</div>
    <div className="mt-4 flex gap-2">{page > 1 && <Link className="btn-plain" href={link(page - 1)}>Newer</Link>}{rows.length > 60 && <Link className="btn-plain" href={link(page + 1)}>Older</Link>}</div></>;
}
