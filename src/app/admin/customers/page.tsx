import { FileLink } from "@/components/file-link";
import Link from "@/components/link";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, rupees, today } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Customers" };
type C = { email: string; name: string | null; phone: string | null; city: string | null; orders: number; spent: number; repeat: boolean; has_account: boolean; last_order: string | null };
export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; page?: string }> }) {
  const s = await searchParams, page = Math.max(1, Number(s.page) || 1);
  const { supabase: db } = await requireAdmin();
  const all = (must(await db.rpc("admin_report", { p_from: today(), p_to: today(), p_sections: ["customers"] })) as { customers: C[] }).customers;
  const q = s.q?.toLowerCase().trim();
  const rows = all.filter((c) => (!q || [c.name, c.email, c.phone].some((x) => x?.toLowerCase().includes(q))) && (s.show !== "repeat" || c.repeat) && (s.show !== "none" || !c.orders));
  const repeat = all.filter((c) => c.repeat).length, buyers = all.filter((c) => c.orders).length;
  return (
    <><PageHead title="Customers">{(["xlsx", "csv", "pdf"] as const).map((x) => <FileLink key={x} className="btn-plain" href={`/admin/reports/download?report=customers&format=${x}&download=1`}>{x.toUpperCase()}</FileLink>)}</PageHead>
      <p className="mb-4 text-sm text-muted">{buyers} {buyers === 1 ? "person has" : "people have"} bought. {repeat} came back for more{buyers > 0 && ` (${Math.round((repeat / buyers) * 100)}%)`}. Guests and accounts with the same email count as one.</p>
      <form className="mb-4 flex flex-wrap gap-2"><input className="field max-w-xs" name="q" defaultValue={s.q} placeholder="Name, email or phone" aria-label="Search customers" /><select className="field w-auto!" name="show" defaultValue={s.show} aria-label="Show"><option value="">Everyone</option><option value="repeat">Repeat customers</option><option value="none">Haven&apos;t bought yet</option></select><button className="btn-plain">Search</button></form>
      <div className="panel overflow-x-auto">{rows.length ? <table className="table-x"><thead><tr><th>Customer</th><th>Phone</th><th>City</th><th className="num">Orders</th><th className="num">Spent</th><th>Last order</th></tr></thead><tbody>{rows.slice((page - 1) * 50, page * 50).map((c) => <tr key={c.email}><td><Link className="link font-medium" href={`/admin/customers/view?email=${encodeURIComponent(c.email)}`}>{c.name || c.email}</Link><span className="block text-muted">{c.email}</span></td><td>{c.phone}</td><td>{c.city}</td><td className="num">{c.orders} {c.repeat && <Badge value="active">Repeat</Badge>}</td><td className="num">{rupees(c.spent)}</td><td>{date(c.last_order)}</td></tr>)}</tbody></table> : <Empty>No customers match.</Empty>}</div>
      <div className="mt-4 flex gap-2">{page > 1 && <Link className="btn-plain" href={`?${new URLSearchParams({ q: s.q ?? "", show: s.show ?? "", page: String(page - 1) })}`}>Previous</Link>}{rows.length > page * 50 && <Link className="btn-plain" href={`?${new URLSearchParams({ q: s.q ?? "", show: s.show ?? "", page: String(page + 1) })}`}>Next</Link>}</div></>
  );
}
