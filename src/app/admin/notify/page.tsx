import { deleteAlert, tellPeople } from "../actions";
import { FileLink } from "@/components/file-link";
import { ActionForm, Submit } from "@/components/form";
import Link from "@/components/link";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { alertRows, type AlertQuery } from "@/lib/alerts";
import { requireAdmin } from "@/lib/auth";
import { emailReady } from "@/lib/email";
import { date } from "@/lib/format";
import { must } from "@/lib/must";
import { orderingOpen } from "@/lib/ordering";

export const metadata = { title: "Notify Me subscribers" };
export default async function Subscribers({ searchParams }: { searchParams: Promise<AlertQuery & { page?: string }> }) {
  const s = await searchParams, page = Math.max(1, Number(s.page) || 1), size = 50;
  const { supabase: db } = await requireAdmin();
  const [{ rows, count }, waiting, open] = await Promise.all([alertRows(db, s, (page - 1) * size, size), db.from("product_alerts").select("product_id, notified_at, product:products(name, status, product_variants(available))").limit(5000).then(must), orderingOpen()]);
  const by = new Map<string, { name: string; n: number; ready: boolean }>();
  for (const w of waiting as unknown as { product_id: string; notified_at: string | null; product: { name: string; status: string; product_variants: { available: number }[] } }[]) {
    const e = by.get(w.product_id) ?? { name: w.product.name, n: 0, ready: w.product.status === "active" && w.product.product_variants.some((v) => v.available > 0) };
    if (!w.notified_at) e.n++;
    by.set(w.product_id, e);
  }
  const keep = Object.fromEntries(Object.entries({ q: s.q, product: s.product, state: s.state }).filter(([, v]) => v)) as Record<string, string>;
  const link = (extra: Record<string, string>) => new URLSearchParams({ ...keep, ...extra }).toString();
  const mail = emailReady();
  return (
    <>
      <PageHead title="Notify Me subscribers">{(["xlsx", "csv"] as const).map((x) => <FileLink key={x} className="btn-plain" href={`/admin/notify/export?${link({ format: x })}`}>{x.toUpperCase()}</FileLink>)}</PageHead>
      {!mail && <p role="alert" className="mb-4 rounded-lg bg-warn-wash p-4 text-sm text-warn">No email service is connected, so people on this list haven&apos;t been emailed anything. Their details are saved. <Link href="/admin/settings" className="link">See Settings</Link></p>}
      {by.size > 0 && <Panel title="Waiting, by product" className="mb-6" flush><ul className="divide-y divide-line">{[...by].sort((a, b) => b[1].n - a[1].n).map(([id, p]) => <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span><Link className="link font-medium" href={`?product=${id}`}>{p.name}</Link> <span className="text-muted">{p.n} waiting</span></span>
        {p.n > 0 && (p.ready ? mail && open ? <ActionForm action={tellPeople} confirm={`Email ${Math.min(p.n, 50)} people that ${p.name} is available?`} className="flex items-center gap-3"><input type="hidden" name="product" value={id} /><Submit className="btn-main">Email them now</Submit></ActionForm> : <span className="text-muted">In stock. {open ? "Connect email to tell them." : "They can be told once ordering opens."}</span> : <span className="text-muted">Not in stock yet</span>)}</li>)}</ul></Panel>}
      <form className="panel mb-4 grid grid-cols-2 gap-2.5 p-3 sm:gap-3 sm:p-4 lg:grid-cols-[2fr_2fr_1fr_auto]"><input className="field max-lg:col-span-2" name="q" defaultValue={s.q} placeholder="Email or phone" aria-label="Search subscribers" /><select className="field" name="product" defaultValue={s.product} aria-label="Product"><option value="">Every product</option>{[...by].map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select><select className="field" name="state" defaultValue={s.state} aria-label="Show"><option value="">Everyone</option><option value="waiting">Still waiting</option><option value="told">Already emailed</option><option value="phone">Left a phone number</option></select><button className="btn-main max-lg:col-span-2">Search</button></form>
      <p className="mb-3 text-sm text-muted">Phone numbers are for you to call. The site never texts or calls anyone.</p>
      <div className="panel overflow-x-auto">{rows.length ? <table className="table-x"><thead><tr><th>Email</th><th>Phone</th><th>Product</th><th>Asked on</th><th>Status</th><th /></tr></thead><tbody>{rows.map((r) => <tr key={r.product_id + r.email}><td><a className="link break-all" href={`mailto:${r.email}`}>{r.email}</a></td><td>{r.phone ? <a className="link" href={`tel:+91${r.phone}`}>{r.phone}</a> : <span className="text-muted">Not given</span>}</td><td>{r.product.name}</td><td>{date(r.created_at)}</td><td><Badge value={r.notified_at ? "resolved" : "waiting"}>{r.notified_at ? `Emailed ${date(r.notified_at)}` : "Waiting"}</Badge></td><td><ActionForm action={deleteAlert} confirm={`Remove ${r.email} from this list?`} className=""><input type="hidden" name="product" value={r.product_id} /><input type="hidden" name="email" value={r.email} /><Submit className="link text-bad">Remove</Submit></ActionForm></td></tr>)}</tbody></table> : <Empty>{Object.keys(keep).length ? "Nobody matches." : "Nobody yet. People join from the Notify me button on products that are out of stock or coming soon."}</Empty>}</div>
      <div className="mt-4 flex items-center justify-between text-sm text-muted"><p>{count} {count === 1 ? "entry" : "entries"}</p><div className="flex gap-2">{page > 1 && <Link className="btn-plain" href={`?${link({ page: String(page - 1) })}`}>Newer</Link>}{count > page * size && <Link className="btn-plain" href={`?${link({ page: String(page + 1) })}`}>Older</Link>}</div></div>
    </>
  );
}
