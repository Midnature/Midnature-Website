import { notFound } from "next/navigation";
import { Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getManifest, getStatus, missingStore, sizeOf } from "@/lib/backups";
import { dateTime, label } from "@/lib/format";

export const metadata = { title: "Inside a backup" };
const FILES: Record<string, [string, string]> = {
  "database.dump": ["Database", "All records, for a full restore. Opens with Postgres 17's pg_restore"], "spreadsheets.zip": ["Spreadsheets", "The same records as CSV files, to open in Excel or Google Sheets"], "auth.sql": ["Customer sign-ins", "Accounts with scrambled passwords"],
  "auth-schema.dump": ["Sign-in structure", "Used when checking the backup"], "migrations.tar.gz": ["Database rules", "Rebuilds an empty project"],
};
export default async function Inside({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  if (!/^\d{8}T\d{6}Z$/.test(id) || missingStore().length) notFound();
  const run = (await getStatus()).runs.find((r) => r.id === id);
  const m = run?.folder ? await getManifest(run.folder) : null;
  if (!run?.folder || !m) notFound();
  const link = (key: string, name: string) => `/admin/backups/download?${new URLSearchParams({ key, name })}`;
  return (
    <><PageHead title={`Backup of ${dateTime(m.created)}`} back={{ href: "/admin/backups", label: "Backup & Recovery" }} />
      <p className="mb-6 rounded-lg bg-gold-wash p-4 text-sm">These files hold customers&apos; names, addresses, phone numbers and orders. Keep downloads somewhere private, and delete them when you&apos;re done. Links work for five minutes, and each download is written in the activity log.</p>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Files" flush><ul className="divide-y divide-line text-sm">{m.files.map((f) => <li key={f.name} className="flex items-start justify-between gap-3 px-4 py-3"><span><a className="link font-medium" href={link(`${run.folder}/${f.name}`, f.name)}>{FILES[f.name]?.[0] ?? f.name}</a><span className="block text-muted">{FILES[f.name]?.[1]}</span></span><span className="tabular-nums">{sizeOf(f.size)}</span></li>)}</ul></Panel>
        <Panel title="Records" flush><table className="table-x"><tbody><tr><td>Customer accounts</td><td className="num">{m.accounts}</td></tr>{m.tables.filter((t) => t.schema === "public").map((t) => <tr key={t.name}><td>{label(t.name)}</td><td className="num">{t.rows}</td></tr>)}</tbody></table></Panel>
      </div>
      <div className="mt-6"><Panel title="Photos and videos" flush>{m.storage.length ? <ul className="divide-y divide-line text-sm">{m.storage.slice(0, 500).map((f) => <li key={`${f.bucket}/${f.path}`} className="flex justify-between gap-3 px-4 py-2"><a className="link break-all" href={link(`files/${f.sha256}`, f.path.split("/").pop()!)}>{f.bucket}/{f.path}</a><span className="tabular-nums">{sizeOf(f.size)}</span></li>)}</ul> : <Empty>There were none when this backup was made.</Empty>}{m.storage.length > 500 && <p className="px-4 py-3 text-sm text-muted">Showing the first 500 of {m.storage.length}.</p>}</Panel></div></>
  );
}
