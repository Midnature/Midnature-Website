/* node restore.mjs --backup <id> --target rehearsal|staging|production --what everything|database|files [--confirm "RESTORE <id>"]
   rehearsal   restores into a throwaway database and deletes it. Touches nothing.
   staging     restores into the separate staging project.
   production  replaces the live shop's records. Needs the exact confirmation, and saves the present state first.
               --skip-safety leaves that out, for when the live database is too broken to copy. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backup, rehearse } from "./backup.mjs";
import { Safe, connect, detail, encodePath, fetchBackup, need, note, pool, projectOf, readStatus, reason, restoreDatabase, say, sha256, storageHeaders, store } from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const id = arg("backup", ""), target = arg("target", "rehearsal"), what = arg("what", "everything"), confirm = arg("confirm", "") ?? "", by = arg("by", "github");

async function main() {
  if (!/^\d{8}T\d{6}Z$/.test(id)) throw new Safe("Give the backup's id, such as 20261224T193005Z");
  if (!["rehearsal", "staging", "production"].includes(target)) throw new Safe("Unknown target");
  if (!["everything", "database", "files"].includes(what)) throw new Safe("Unknown choice of what to restore");
  // Checked again here, so nothing upstream can skip it.
  if (target === "production" && confirm !== `RESTORE ${id}`) throw new Safe(`The live shop was not touched. To replace its records, the confirmation must be exactly: RESTORE ${id}`);
  const r2 = store(), started = new Date();
  const run = (await readStatus(r2)).runs.find((x) => x.id === id);
  const monthly = !run?.folder && (await r2.get(`backups/monthly/${id}/manifest.json`)) ? `backups/monthly/${id}` : null;
  const folder = run?.folder ?? monthly;
  if (!folder) throw new Safe("That backup isn't in the store");
  const entry = { id: started.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), backup: id, target, what, by, status: "running", stage: "Downloading and checking the backup", started: started.toISOString() };
  const stage = async (s) => { entry.stage = s; say(s); await note(r2, "restores", entry); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mn-restore-"));
  try {
    await stage("Downloading and checking the backup");
    const manifest = await fetchBackup(r2, folder, tmp);

    if (target === "rehearsal") {
      await stage("Restoring into a throwaway database");
      if (what !== "files") await rehearse(need("SCRATCH_DB_URL")[0], tmp, manifest);
      await stage("Reading every photo and video");
      if (what !== "database") await pool(manifest.storage, 4, async (f) => { const b = await r2.get(`files/${f.sha256}`); if (!b || sha256(b) !== f.sha256) throw new Safe("A photo or video in this backup is missing or damaged", `${f.bucket}/${f.path}`); });
    } else {
      const p = target === "production" ? "" : "STAGING_";
      const [url, base, key] = need(`${p}SUPABASE_DB_URL`, `${p}SUPABASE_URL`, `${p}SUPABASE_SECRET_KEY`);
      const same = projectOf(url) === manifest.project || new URL(base).host === new URL(manifest.origin).host;
      if (target === "staging") {
        const live = process.env.SUPABASE_DB_URL && projectOf(process.env.SUPABASE_DB_URL), liveBase = process.env.SUPABASE_URL;
        if (same || projectOf(url) === live || (liveBase && new URL(liveBase).host === new URL(base).host)) throw new Safe("The staging details point at the live project. Nothing was changed. Use a separate Supabase project for staging");
      }
      if (target === "production") {
        await stage("Saving the shop as it is now, in case you want it back");
        let exists = false;
        const db = await connect(url); try { exists = !!(await db.query("select to_regclass('public.orders') as t")).rows[0].t; } finally { await db.end(); }
        if (exists && !process.argv.includes("--skip-safety")) {
          try { entry.safety = (await backup({ kind: "safety", by })).id; } catch (e) {
            if (!e.saved) throw e;
            // Damaged records can't pass the checks. That is often why someone is restoring, so keep the copy and go on.
            entry.safety = e.saved; entry.warning = "The shop's records were already damaged, so the copy saved first is unchecked";
            say("  The present records don't pass the checks. An unchecked copy was saved, and the restore goes on.");
          }
        }
      }
      if (what !== "files") { await stage("Restoring and checking the database"); await restoreDatabase({ dir: tmp, url, manifest, target: base.replace(/\/$/, "") }); }
      if (what !== "database") { await stage("Restoring photos and videos"); entry.files_restored = await restoreFiles({ r2, manifest, url, base, key }); }
    }
    Object.assign(entry, { status: "verified", stage: "Done", finished: new Date().toISOString() });
    await note(r2, "restores", entry);
    say("Restored and checked.");
  } catch (e) {
    Object.assign(entry, { status: "failed", finished: new Date().toISOString(), error: reason(e), detail: detail(e) });
    await note(r2, "restores", entry).catch(() => {});
    throw e;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Puts back files that are missing or different. Never deletes one that is there now. */
async function restoreFiles({ r2, manifest, url, base, key }) {
  const db = await connect(url);
  let have;
  try { have = new Map((await db.query("select bucket_id as b, name as n, trim(both '\"' from metadata ->> 'eTag') as e from storage.objects o where to_jsonb(o) ->> 'archived_at' is null and coalesce(to_jsonb(o) ->> 'is_delete_marker', 'false') = 'false'")).rows.map((o) => [`${o.b}/${o.n}`, o.e])); } finally { await db.end(); }
  const todo = manifest.storage.filter((f) => have.get(`${f.bucket}/${f.path}`) !== f.md5);
  await pool(todo, 3, async (f) => {
    const b = await r2.get(`files/${f.sha256}`);
    if (!b || sha256(b) !== f.sha256) throw new Safe("A photo or video in this backup is missing or damaged", `${f.bucket}/${f.path}`);
    const at = `${base}/storage/v1/object/${f.bucket}/${encodePath(f.path)}`;
    const up = await fetch(at, { method: "POST", body: b, headers: { ...storageHeaders(key), "content-type": f.type || "application/octet-stream", "cache-control": f.cache || "max-age=31536000", "x-upsert": "true" } });
    if (!up.ok) throw new Safe(`Supabase Storage refused a file with status ${up.status}. Files restored so far stay in place; it is safe to run this again`, `${f.bucket}/${f.path}: ${(await up.text()).slice(0, 300)}`);
    const back = await fetch(`${at}?check=${Date.now()}`, { headers: storageHeaders(key) });
    if (!back.ok || sha256(Buffer.from(await back.arrayBuffer())) !== f.sha256) throw new Safe("A restored file didn't match the backup", `${f.bucket}/${f.path}`);
  });
  return todo.length;
}

main().catch((e) => { console.error(`RESTORE FAILED. ${reason(e)}.`); process.exit(1); });
