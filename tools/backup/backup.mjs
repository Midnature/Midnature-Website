/* node backup.mjs --kind daily|manual|safety [--if-due] [--by schedule|admin|...]
   Copies the database and every Storage file to R2, downloads the copy again, restores it into a scratch database and
   compares every record. Only a backup that passes all of that is called verified. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Safe, connect, detail, encodePath, fetchBackup, fingerprint, md5, megabytes, need, note, pool, projectOf, quoted, readStatus, reason, restoreDatabase, run, say, sha256, storageHeaders, store, tablesOf } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const DAY = 864e5;
const KEEP = { daily: 30 * DAY, manual: 90 * DAY, safety: 90 * DAY, monthly: 731 * DAY, unverified: 7 * DAY };
/** Below R2's free 10 GB, so a bill can't start by surprise. */
const MAX = Number(process.env.BACKUP_MAX_GB || 9) * 1e9;
const indiaMonth = (d) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 7);

export async function backup({ kind, by = "admin", ifDue = false }) {
  const [url, base, key] = need("SUPABASE_DB_URL", "SUPABASE_URL", "SUPABASE_SECRET_KEY");
  const [scratchUrl] = need("SCRATCH_DB_URL");
  const r2 = store();
  const before = await readStatus(r2);
  const good = before.runs.filter((x) => x.status === "verified");
  if (ifDue && good.some((x) => x.kind === "daily" && Date.now() - new Date(x.started) < 20 * 3600e3)) { say("A verified daily backup from the last 20 hours exists. Nothing to do."); return null; }

  const started = new Date(), id = started.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const folder = `backups/${kind}/${id}`;
  const entry = { id, kind, folder, by, status: "running", stage: "Copying the database", started: started.toISOString() };
  const stage = async (s) => { entry.stage = s; say(s); await note(r2, "runs", entry); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mn-backup-"));
  let db;
  try {
    await stage("Copying the database");
    db = await connect(url);
    // One frozen moment: the counts, the copy and the file list all describe the same instant.
    await db.query("begin isolation level repeatable read read only");
    const snap = (await db.query("select pg_export_snapshot() as s")).rows[0].s;
    const names = await tablesOf(db);
    if (!names.some((x) => x.t === "orders")) throw new Safe("The database has no MIDNATURE tables yet, so there is nothing to back up. Set up the database first");
    const tables = [];
    for (const { s, t } of names) { const r = (await db.query(fingerprint(s, t))).rows[0]; tables.push({ schema: s, name: t, rows: r.n, mark: r.mark }); }
    const accounts = (await db.query("select count(*)::text as n from auth.users")).rows[0].n;
    const listing = (await db.query("select bucket_id as bucket, name as path, updated_at as at, metadata ->> 'mimetype' as type, metadata ->> 'cacheControl' as cache from storage.objects o where name not like '%.emptyFolderPlaceholder' and to_jsonb(o) ->> 'archived_at' is null and coalesce(to_jsonb(o) ->> 'is_delete_marker', 'false') = 'false' order by 1, 2")).rows;
    const version = (await db.query("show server_version")).rows[0].server_version;
    const dump = (...a) => run("pg_dump", ["-d", url, `--snapshot=${snap}`, "--no-owner", ...a]);
    await dump("-Fc", "-n", "public", "-n", "private", "-f", path.join(tmp, "database.dump"));
    await dump("--data-only", "-t", "auth.users", "-t", "auth.identities", "-f", path.join(tmp, "auth.sql"));
    await dump("-Fc", "--schema-only", "--no-privileges", "-n", "auth", "-f", path.join(tmp, "auth-schema.dump"));
    // The same records as spreadsheets, to read without any special program.
    const sheets = path.join(tmp, "spreadsheets"); fs.mkdirSync(sheets);
    for (const t of tables.filter((x) => x.schema === "public" && x.rows !== "0" && !["chat_codes"].includes(x.name))) {
      await run("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", url, "-c", `\\copy (select * from ${quoted(t.schema, t.name)}) to '${path.join(sheets, `${t.name}.csv`)}' csv header`]);
    }
    if (!fs.readdirSync(sheets).length) fs.writeFileSync(path.join(sheets, "empty.txt"), "No records yet.\n");
    await run("zip", ["-q", "-r", "../spreadsheets.zip", "."], { cwd: sheets }); fs.rmSync(sheets, { recursive: true });
    await run("tar", ["-czf", path.join(tmp, "migrations.tar.gz"), "-C", path.join(here, "../../supabase"), "migrations"]);

    await stage("Copying photos and videos");
    const held = new Map((await r2.list()).map((o) => [o.key, o]));
    let last = new Map();
    for (const g of good) { const m = await r2.get(`${g.folder}/manifest.json`); if (m) { last = new Map(JSON.parse(m).storage.map((f) => [`${f.bucket}/${f.path}`, f])); break; } }
    const storage = [], fresh = [], gone = [];
    let newBytes = 0;
    const total = () => [...held.values()].reduce((n, o) => n + o.size, 0);
    await pool(listing, 4, async (o) => {
      const at = new Date(o.at).toISOString(), old = last.get(`${o.bucket}/${o.path}`);
      if (old && old.at === at && held.get(`files/${old.sha256}`)?.size === old.size) { storage.push(old); return; }
      const r = await fetch(`${base}/storage/v1/object/${o.bucket}/${encodePath(o.path)}`, { headers: storageHeaders(key), signal: AbortSignal.timeout(180000) }).catch((e) => { throw new Safe("Supabase Storage could not be reached", e.message); });
      if (r.status === 404 || r.status === 400) { gone.push(o); return; }
      if (!r.ok) throw new Safe(`Supabase Storage refused a file with status ${r.status}`, `${o.bucket}/${o.path}`);
      const b = Buffer.from(await r.arrayBuffer()), sum = sha256(b), name = `files/${sum}`;
      if (!held.has(name)) {
        if (total() + b.length > MAX) throw new Safe(`The backup store is nearly at its ${MAX / 1e9} GB limit, set to stay inside R2's free 10 GB. Delete unused product videos, or raise BACKUP_MAX_GB and accept a small charge`);
        held.set(name, { key: name, size: b.length, at: new Date() });
        await r2.put(name, b, o.type || undefined); fresh.push(name); newBytes += b.length;
      }
      storage.push({ bucket: o.bucket, path: o.path, at, size: b.length, sha256: sum, md5: md5(b), type: o.type, cache: o.cache });
    });
    await db.query("commit");
    for (const g of gone) { // fine if it was deleted a moment ago, a fault if Supabase still lists it
      if ((await db.query("select 1 from storage.objects o where bucket_id = $1 and name = $2 and to_jsonb(o) ->> 'archived_at' is null and coalesce(to_jsonb(o) ->> 'is_delete_marker', 'false') = 'false'", [g.bucket, g.path])).rowCount) throw new Safe("Supabase lists a file that it can't provide", `${g.bucket}/${g.path}`);
    }
    storage.sort((a, b) => (a.bucket + a.path < b.bucket + b.path ? -1 : 1));

    await stage("Saving to the backup store");
    const files = fs.readdirSync(tmp).sort().map((name) => { const b = fs.readFileSync(path.join(tmp, name)); return { name, size: b.length, sha256: sha256(b) }; });
    const size = files.reduce((n, f) => n + f.size, 0);
    if (total() + size * 2 > MAX) throw new Safe(`The backup store is nearly at its ${MAX / 1e9} GB limit, set to stay inside R2's free 10 GB`);
    const manifest = { format: 1, id, kind, created: started.toISOString(), project: projectOf(url), origin: base, postgres: version, accounts, tables, files, storage, verified: null };
    for (const f of files) await r2.put(`${folder}/${f.name}`, fs.readFileSync(path.join(tmp, f.name)));
    await r2.put(`${folder}/manifest.json`, JSON.stringify(manifest), "application/json");

    await stage("Checking: downloading the copy and restoring it");
    const copy = path.join(tmp, "copy");
    await fetchBackup(r2, folder, copy, { verified: false });
    await rehearse(scratchUrl, copy, manifest);
    // New files are read back every time, and all of them on Sundays, once a month and in every manual backup.
    const deep = kind !== "daily" || started.getUTCDay() === 0 || !good.some((x) => x.monthly && indiaMonth(new Date(x.started)) === indiaMonth(started));
    const now = new Map((await r2.list("files/")).map((o) => [o.key, o.size]));
    const wanted = new Map(storage.map((f) => [`files/${f.sha256}`, f]));
    for (const [k, f] of wanted) if (now.get(k) !== f.size) throw new Safe("A photo or video is missing from the backup store", `${f.bucket}/${f.path}`);
    await pool(deep ? [...wanted.keys()] : fresh, 4, async (k) => { const b = await r2.get(k); if (!b || sha256(b) !== k.slice(6)) throw new Safe("A photo or video in the backup store is damaged", k); });

    manifest.verified = { at: new Date().toISOString(), restored: true, every_file_read: deep };
    await r2.put(`${folder}/manifest.json`, JSON.stringify(manifest), "application/json");
    // The first good daily backup of each month (India time) is also filed as that month's archive.
    const monthly = kind === "daily" && !good.some((x) => x.monthly && indiaMonth(new Date(x.started)) === indiaMonth(started));
    if (monthly) {
      const f = `backups/monthly/${id}`;
      for (const x of files) await r2.put(`${f}/${x.name}`, fs.readFileSync(path.join(copy, x.name)));
      await r2.put(`${f}/manifest.json`, JSON.stringify({ ...manifest, kind: "monthly" }), "application/json");
      await fetchBackup(r2, f, path.join(tmp, "monthly"));
    }
    Object.assign(entry, { status: "verified", stage: "Done", finished: new Date().toISOString(), monthly, bytes: size, download: files.map((f) => ({ name: f.name, size: f.size })), tables: tables.length, rows: tables.reduce((n, t) => n + Number(t.rows), 0), files: storage.length, files_bytes: storage.reduce((n, f) => n + f.size, 0), new_files: fresh.length, new_bytes: newBytes, deep });
    await note(r2, "runs", entry);
    let used;
    try { used = await prune(r2, id); } catch (e) { say("Old backups were not tidied this time."); entry.warning = `Old backups weren't tidied: ${reason(e)}`; used = (await r2.list()).reduce((n, o) => n + o.size, 0); }
    await note(r2, "runs", entry, { used, limit: MAX });
    say(`Verified. ${tables.length} tables restored and compared, ${megabytes(size)}, ${monthly ? "also kept as this month's archive" : `kind: ${kind}`}.`);
    return entry;
  } catch (e) {
    e.saved = entry.stage.startsWith("Checking") && id; // the copy is in the store, but unproven
    Object.assign(entry, { status: "failed", finished: new Date().toISOString(), error: reason(e), detail: detail(e) });
    await note(r2, "runs", entry).catch(() => say("The failure could not be written to the backup store either."));
    throw e;
  } finally {
    await db?.end().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Restores into an empty scratch database, exactly the way a real recovery would, then throws it away. */
export async function rehearse(admin, dir, manifest) {
  const name = `rehearsal_${Date.now()}`, a = await connect(admin), url = new URL(admin); url.pathname = `/${name}`;
  await a.query(`create database ${name}`);
  try {
    const db = await connect(url.href);
    try {
      for (const r of ["anon", "authenticated", "service_role", "supabase_auth_admin", "supabase_storage_admin", "authenticator", "dashboard_user"]) await db.query(`do $$ begin create role ${r}; exception when duplicate_object then null; end $$`);
      await run("pg_restore", ["--no-owner", "--no-privileges", "--section=pre-data", "-d", url.href, path.join(dir, "auth-schema.dump")]);
      await db.query(`do $$ begin alter table auth.users add primary key (id); exception when invalid_table_definition then null; end $$;
        grant usage on schema auth to anon, authenticated, service_role;
        create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
        create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb, updated_at timestamptz); alter table storage.objects enable row level security`);
    } finally { await db.end(); }
    await restoreDatabase({ dir, url: url.href, manifest });
  } finally { await a.query(`drop database if exists ${name} with (force)`).catch(() => {}); await a.end(); }
}

/** Removes backups past their time, never the three newest good ones, and files that no remaining backup needs. */
async function prune(r2, current) {
  const all = await r2.list(), s = await readStatus(r2), now = Date.now();
  const folders = new Map();
  for (const o of all) { const m = /^(backups\/(\w+)\/([^/]+))\//.exec(o.key); if (m) folders.set(m[1], { kind: m[2], id: m[3], at: Math.max(o.at.getTime(), folders.get(m[1])?.at ?? 0), keys: [...(folders.get(m[1])?.keys ?? []), o.key] }); }
  const verified = new Set(s.runs.filter((x) => x.status === "verified").map((x) => x.id));
  const newest = new Set([...verified].sort().reverse().slice(0, 3));
  const dead = new Set();
  for (const f of folders.values()) {
    if (newest.has(f.id) || f.id === current) continue;
    const good = f.kind === "monthly" || verified.has(f.id) || JSON.parse((await r2.get(f.keys.find((k) => k.endsWith("manifest.json")) ?? "none")) ?? "{}").verified;
    if (now - f.at > (good ? KEEP[f.kind] ?? KEEP.monthly : f.kind === "safety" ? KEEP.safety : KEEP.unverified)) for (const k of f.keys) { await r2.drop(k); dead.add(k); }
  }
  const needed = new Set();
  for (const f of folders.values()) {
    const k = f.keys.find((x) => x.endsWith("manifest.json"));
    if (f.keys.some((x) => dead.has(x))) continue;
    if (!k) continue;
    const m = await r2.get(k);
    if (!m) throw new Safe("A backup's contents list could not be read, so no files were removed");
    JSON.parse(m).storage.forEach((x) => needed.add(`files/${x.sha256}`));
  }
  for (const o of all) if (o.key.startsWith("files/") && !needed.has(o.key) && now - o.at.getTime() > 2 * DAY) { await r2.drop(o.key); dead.add(o.key); }
  if (dead.size) {
    const left = new Set((await r2.list("backups/")).map((o) => o.key.split("/").slice(0, 3).join("/")));
    const t = await readStatus(r2);
    t.runs = t.runs.map((x) => (x.status === "verified" && !left.has(x.folder) ? { ...x, folder: left.has(`backups/monthly/${x.id}`) ? `backups/monthly/${x.id}` : null } : x));
    await r2.put("status/index.json", JSON.stringify(t), "application/json");
    say("Old backups past their time were removed.");
  }
  return (await r2.list()).reduce((n, o) => n + o.size, 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
  const kind = arg("kind", "manual");
  if (!["daily", "manual"].includes(kind)) { say("Unknown kind of backup"); process.exit(1); }
  backup({ kind, by: arg("by", "github"), ifDue: process.argv.includes("--if-due") }).catch((e) => { console.error(`BACKUP FAILED. ${reason(e)}.`); process.exit(1); });
}
