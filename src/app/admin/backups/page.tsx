import { backUpNow } from "./actions";
import { Live } from "@/components/admin/live";
import { RestoreForm } from "@/components/admin/restore-form";
import { ActionForm, Submit } from "@/components/form";
import Link from "@/components/link";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { REPO, canStart, getStatus, hoursSince, lastGood, missingStore, askGithub, sizeOf, stuck, type Restore, type Run, type Status } from "@/lib/backups";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Backup & Recovery" };
const KIND: Record<string, string> = { daily: "Daily", manual: "By hand", safety: "Before a restore" };
const TARGET: Record<string, string> = { rehearsal: "Practice", staging: "Staging project", production: "Live shop" };
const WHAT: Record<string, string> = { everything: "Everything", database: "Records", files: "Photos and videos" };
const GUIDE = `https://github.com/${REPO}/blob/launch/docs/BACKUPS.md`;
const word = (r: { status: string; started: string }) => (stuck(r) ? <Badge value="failed">Didn&apos;t finish</Badge> : r.status === "running" ? <Badge value="pending">Running</Badge> : r.status === "verified" ? <Badge value="active">Verified</Badge> : <Badge value="failed">Failed</Badge>);

export default async function Backups() {
  await requireAdmin();
  const missing = missingStore();
  let s: Status = { runs: [], restores: [] }, problem = "";
  const [status, job] = await Promise.allSettled([missing.length ? Promise.resolve(s) : getStatus(), askGithub()]);
  if (status.status === "fulfilled") s = status.value; else problem = (status.reason as Error).message;
  const hub = job.status === "fulfilled" ? job.value : null, gh = hub?.job ?? null;
  const daysLeft = hub?.expires ? Math.floor(-hoursSince(hub.expires) / 24) : null;
  const good = lastGood(s), newest = s.runs[0], ago = good ? hoursSince(good.finished ?? good.started) : null;
  const moving = [...s.runs.slice(0, 1), ...s.restores.slice(0, 1)].some((r) => r.status === "running" && !stuck(r));
  const waiting = gh && gh.status !== "completed" && !moving;
  // A job can stop before it is able to write its own status, for example when a secret is missing.
  const silent = gh && gh.status === "completed" && gh.conclusion !== "success" && gh.conclusion !== "cancelled" && ![...s.runs, ...s.restores].some((r) => new Date(r.started) >= new Date(new Date(gh.created_at).getTime() - 60000));
  const late = ago !== null && ago > 30;
  const usable = s.runs.filter((r) => r.status === "verified" && r.folder);
  return (
    <>
      {(moving || waiting) && <Live every={8000} />}
      <PageHead title="Backup & Recovery"><a className="btn-plain" href={GUIDE} target="_blank" rel="noreferrer">Recovery guide</a></PageHead>
      {missing.length > 0 && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">Backups aren&apos;t connected yet, so nothing is being backed up as far as this page can tell. Still needed in Cloudflare: {missing.join(", ")}. The <a className="link" href={GUIDE} target="_blank" rel="noreferrer">guide</a> has each step.</p>}
      {problem && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">The backup store couldn&apos;t be read just now, so this page may be incomplete. {problem}.</p>}
      {silent && <p role="alert" className="mb-6 rounded-lg bg-bad-wash p-4 text-sm text-bad">The last job stopped on {dateTime(gh.created_at)} before it could report here. <a className="link" href={gh.html_url} target="_blank" rel="noreferrer">See why on GitHub</a>.</p>}
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="forest rounded-xl border border-gold p-6 text-white">
          <h2 className="text-sm text-gold-light">Last successful backup</h2>
          {good ? <><p className="mt-1 text-2xl font-semibold">{dateTime(good.finished)}</p><p className="mt-1 text-sm text-white/85">{ago! < 1 ? "Less than an hour ago" : ago! < 48 ? `${Math.round(ago!)} hours ago` : `${Math.round(ago! / 24)} days ago`}. {late ? "A daily backup is overdue." : "Downloaded again, restored and compared with the shop, record by record."}</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">{[["Records", `${Number(good.rows).toLocaleString("en-IN")} in ${good.tables} tables`], ["Database copy", sizeOf(good.bytes)], ["Photos and videos", good.files ? `${good.files}, ${sizeOf(good.files_bytes)}` : "None yet"]].map(([k, v]) => <div key={k}><dt className="text-xs text-gold-light">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></>
            : <><p className="mt-1 text-2xl font-semibold">None yet</p><p className="mt-1 text-sm text-white/85">Your shop has no verified backup.</p></>}
        </section>
        <Panel title="Back up now"><p className="mb-4 text-sm text-muted">Every day at about 1 am, records, photos and videos are copied to private storage at Cloudflare, away from Supabase. The first of each month is kept for two years. Press this before a big change.</p>
          <ActionForm action={backUpNow}><Submit>{waiting || moving ? "Back up again" : "Back up now"}</Submit></ActionForm>
          {(waiting || moving) && <p role="status" className="mt-3 text-sm">{waiting ? "Waiting for GitHub to start…" : `${(newest?.status === "running" ? newest : s.restores[0]).stage}…`}</p>}
          {!canStart() && <p className="mt-3 text-sm text-warn">Not connected: add BACKUP_GITHUB_TOKEN in Cloudflare. The website can&apos;t copy a database itself, so this key lets it ask GitHub to do it. It should only have Actions: Read and write, on this repository.</p>}
          {hub?.problem && <p role="alert" className="mt-3 rounded-md bg-bad-wash p-3 text-sm text-bad">{hub.problem}</p>}
          {daysLeft !== null && !hub?.problem && <p className={`mt-3 text-sm ${daysLeft < 21 ? "text-warn" : "text-muted"}`}>The GitHub key works for {daysLeft} more days{daysLeft < 21 && ". Make a new one before then"}.</p>}
          {s.used != null && s.limit && <div className="mt-5 border-t border-line pt-4 text-sm"><p className="flex justify-between"><span>Backup storage</span><span className="tabular-nums">{sizeOf(s.used)} of {sizeOf(s.limit)}</span></p><div className="mt-2 h-1.5 rounded-full bg-sand"><div className={`h-full rounded-full ${s.used / s.limit > 0.8 ? "bg-bad" : "bg-gold"}`} style={{ width: `${Math.max(1, Math.min(100, (s.used / s.limit) * 100))}%` }} /></div><p className="mt-2 text-xs text-muted">Backups stop at this limit, which sits under Cloudflare&apos;s free 10 GB, so a bill can&apos;t start by surprise.</p></div>}</Panel>
      </div>
      <div className="mt-6"><Panel title="Backup history" flush>{s.runs.length ? <table className="table-x"><thead><tr><th>Started</th><th>Kind</th><th>Status</th><th className="num">Database</th><th className="num">Photos and videos</th><th>Download</th></tr></thead><tbody>{s.runs.slice(0, 60).map((r) => <History key={r.id} r={r} />)}</tbody></table> : <Empty>{missing.length ? "This fills in once backups are connected." : "No backups yet. Press Back up now to make the first."}</Empty>}</Panel></div>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Restore">{usable.length ? <RestoreForm backups={usable.slice(0, 60).map((r) => ({ id: r.id, name: `${dateTime(r.started)}, ${KIND[r.kind].toLowerCase()}${r.monthly ? ", monthly archive" : ""}` }))} /> : <p className="text-sm text-muted">You can restore once there is a verified backup.</p>}</Panel>
        <Panel title="Restore history" flush>{s.restores.length ? <ul className="divide-y divide-line text-sm">{s.restores.slice(0, 20).map((r) => <RestoreRow key={r.id} r={r} />)}</ul> : <Empty>Nothing restored yet. A practice run every few months shows that recovery works.</Empty>}</Panel>
      </div>
    </>
  );
}

const Why = ({ r }: { r: Run | Restore }) => <>{r.status === "running" && !stuck(r) && <span className="block text-xs text-muted">{r.stage}</span>}{r.error && <details className="mt-1 text-xs text-bad"><summary>{r.error}</summary>{r.detail && <p className="mt-1 max-w-md break-words text-muted">{r.detail}</p>}</details>}{r.warning && <span className="mt-1 block text-xs text-warn">{r.warning}</span>}</>;
function History({ r }: { r: Run }) {
  const get = (name: string, text: string) => r.download?.some((d) => d.name === name) && <a className="link" href={`/admin/backups/download?key=${r.folder}/${name}`}>{text}</a>;
  return <tr><td className="whitespace-nowrap">{dateTime(r.started)}</td><td>{KIND[r.kind]}{r.monthly && <span className="block text-xs text-honey">Monthly archive</span>}</td><td>{word(r)}<Why r={r} /></td><td className="num">{sizeOf(r.bytes)}</td><td className="num">{r.status === "verified" && (r.files ? <>{r.files}, {sizeOf(r.files_bytes)}</> : "None")}</td>
    <td>{r.status === "verified" ? r.folder ? <span className="flex flex-wrap gap-x-4 gap-y-1">{get("database.dump", "Database")}{get("spreadsheets.zip", "Spreadsheets")}<Link className="link" href={`/admin/backups/${r.id}`}>Everything in it</Link></span> : <span className="text-muted">Past its time, removed</span> : ""}</td></tr>;
}
const RestoreRow = ({ r }: { r: Restore }) => <li className="px-4 py-3"><p className="flex flex-wrap items-center gap-2"><span className="font-medium">{TARGET[r.target]}</span>{word(r)}</p><p className="text-muted">{WHAT[r.what]} from backup {r.backup}, {dateTime(r.started)}</p>{r.safety && <p className="text-muted">The shop before it was saved as {r.safety}</p>}<Why r={r} /></li>;
