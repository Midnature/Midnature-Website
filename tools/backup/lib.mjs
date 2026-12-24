/* Shared pieces for backup.mjs and restore.mjs.
   The repository's logs may be public. Nothing here prints customer data, row counts, addresses or keys: details go
   into the private status file in R2, and the log gets a plain sentence. */
import { AwsClient } from "aws4fetch";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

/** An error whose message is safe to show in a public log. `detail` is kept private. */
export class Safe extends Error { constructor(message, detail) { super(message); this.detail = detail; } }
export const say = (t) => console.log(t);
export const need = (...names) => {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) throw new Safe(`Not set up yet. Add these under GitHub > Settings > Secrets and variables > Actions: ${missing.join(", ")}`);
  return names.map((n) => process.env[n]);
};
export const sha256 = (b) => createHash("sha256").update(b).digest("hex");
export const md5 = (b) => createHash("md5").update(b).digest("hex");
export const megabytes = (n) => `${(n / 1048576).toFixed(1)} MB`;

/** Runs a program and keeps what it says out of the log. */
export function run(cmd, args, { cwd, env } = {}) {
  return new Promise((done, fail) => {
    const p = spawn(cmd, args, { cwd, env: { PGSSLMODE: args.some((a) => /@(?!localhost|127\.0\.0\.1|postgres[:/])[^/]+\.[^/]+/.test(a)) ? "require" : "prefer", ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => { if (out.length < 1e6) out += d; });
    p.stderr.on("data", (d) => { if (err.length < 1e5) err += d; });
    p.on("error", (e) => fail(new Safe(`${cmd} could not start`, e.message)));
    p.on("close", (code) => (code ? fail(new Safe(`${cmd} did not finish`, err.trim().slice(-1500))) : done(out)));
  });
}

// ------------------------------------------------------------------ R2
export function store() {
  const [account, bucket, accessKeyId, secretAccessKey] = need("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY");
  const base = `${process.env.R2_ENDPOINT || `https://${account}.r2.cloudflarestorage.com`}/${bucket}`;
  const aws = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 4 });
  const ask = async (method, key, init = {}, ok = []) => {
    let r;
    try { r = await aws.fetch(`${base}/${key}`, { method, ...init }); } catch (e) { throw new Safe("The backup store (R2) could not be reached", e.message); }
    if (!r.ok && !ok.includes(r.status)) throw new Safe(`The backup store (R2) refused a ${method} request with status ${r.status}`, (await r.text()).slice(0, 600));
    return r;
  };
  return {
    async put(key, body, type = "application/octet-stream") { await ask("PUT", key, { body, headers: { "content-type": type, "content-length": String(Buffer.byteLength(body)) } }); },
    async get(key) { const r = await ask("GET", key, {}, [404]); return r.status === 404 ? null : Buffer.from(await r.arrayBuffer()); },
    async drop(key) { await ask("DELETE", key, {}, [404]); },
    async list(prefix = "") {
      const all = [];
      for (let token = ""; ;) {
        const x = await (await ask("GET", `?list-type=2&prefix=${encodeURIComponent(prefix)}${token && `&continuation-token=${encodeURIComponent(token)}`}`)).text();
        for (const [, c] of x.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) all.push({ key: /<Key>([^<]*)/.exec(c)[1].replace(/&amp;/g, "&"), size: Number(/<Size>(\d+)/.exec(c)[1]), at: new Date(/<LastModified>([^<]*)/.exec(c)[1]) });
        if (!/<IsTruncated>true/.test(x)) return all;
        token = /<NextContinuationToken>([^<]*)/.exec(x)[1].replace(/&amp;/g, "&");
      }
    },
  };
}

/** The list the admin page reads. It lives in R2, so it survives even if the whole Supabase project is gone. */
export const STATUS = "status/index.json";
export async function readStatus(r2) { const b = await r2.get(STATUS); return b ? JSON.parse(b) : { runs: [], restores: [] }; }
export async function note(r2, list, entry, extra = {}) {
  const s = await readStatus(r2);
  s[list] = [entry, ...s[list].filter((x) => x.id !== entry.id)].slice(0, 300);
  await r2.put(STATUS, JSON.stringify({ ...s, ...extra }), "application/json");
}
export const reason = (e) => (e instanceof Safe ? e.message : "Something unexpected went wrong");
export const detail = (e) => String(e.detail ?? e.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[database address]").slice(0, 1500);

// ------------------------------------------------------------ database
export const SAME = "set timezone = 'UTC'; set datestyle = 'ISO, MDY'; set intervalstyle = 'postgres'; set extra_float_digits = 1; set bytea_output = 'hex'; set statement_timeout = 0";
export async function connect(url) {
  const db = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1|@postgres[:/]/.test(url) ? false : { rejectUnauthorized: false }, application_name: "midnature-backup", connectionTimeoutMillis: 20000 });
  try { await db.connect(); } catch (e) { throw new Safe("The database could not be reached. Check that the project isn't paused and that the saved connection string is the Session pooler one with the right password", e.message); }
  db.on("error", () => {});
  await db.query(SAME);
  return db;
}
export const quoted = (s, t) => `"${s}"."${t}"`;
/** How many rows a table has and a fingerprint of everything in them. Two copies match only if every value does. */
export const fingerprint = (s, t) => `select count(*)::text as n, coalesce(sum(('x' || substr(md5(t::text), 1, 15))::bit(60)::bigint), 0)::text as mark from only ${quoted(s, t)} t`;
export const tablesOf = async (db) => (await db.query("select n.nspname as s, c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('public', 'private') order by 1, 2")).rows;
/** The part of a connection string that says which project it is. */
export const projectOf = (url) => { const u = new URL(url); return /^postgres\.(.+)$/.exec(decodeURIComponent(u.username))?.[1] ?? /^db\.([^.]+)\./.exec(u.hostname)?.[1] ?? `${u.hostname}:${u.port}${u.pathname}`; };

/** Which parts of a restore are written as one block, so it happens completely or not at all. */
export function restoreSql(manifest, dir, target) {
  const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const inc = (f) => `\\i ${path.join(dir, f)}`;
  const checks = manifest.tables.map((t) => `  execute ${lit(fingerprint(t.schema, t.name))} into n, mark;\n  if n <> ${lit(t.rows)} or mark <> ${lit(t.mark)} then raise exception 'CHECK table ${t.schema}.${t.name} differs from the backup'; end if;`).join("\n");
  return `\\set ON_ERROR_STOP 1
begin;
${SAME.replace(/set (\w+)/g, "set local $1")};
set local lock_timeout = '30s';
set local session_replication_role = replica;
truncate ${manifest.tables.map((t) => quoted(t.schema, t.name)).join(", ")};
do $$ declare t text; begin
  foreach t in array array['refresh_tokens', 'sessions', 'one_time_tokens', 'flow_state', 'mfa_challenges', 'mfa_amr_claims', 'mfa_factors', 'identities', 'users'] loop
    if to_regclass('auth.' || t) is not null then execute format('delete from auth.%I', t); end if;
  end loop;
end $$;
${inc("auth.sql")}
${inc("data.sql")}
${SAME.replace(/set (\w+)/g, "set local $1")};
do $$ declare n text; mark text; c record; bad bigint; begin
${checks}
  select count(*)::text into n from auth.users;
  if n <> ${lit(manifest.accounts)} then raise exception 'CHECK customer accounts differ from the backup'; end if;
  -- Every link between records must lead somewhere: an order to its customer, a payment to its order.
  for c in select conname, conrelid::regclass::text as child, confrelid::regclass::text as parent,
      (select string_agg(format('a.%I = b.%I', x.attname, y.attname), ' and ') from unnest(k.conkey, k.confkey) u(f, g) join pg_attribute x on x.attrelid = k.conrelid and x.attnum = u.f join pg_attribute y on y.attrelid = k.confrelid and y.attnum = u.g) as same,
      (select string_agg(format('a.%I is not null', x.attname), ' and ') from unnest(k.conkey) f join pg_attribute x on x.attrelid = k.conrelid and x.attnum = f) as filled
    from pg_constraint k join pg_namespace s on s.oid = k.connamespace where k.contype = 'f' and s.nspname in ('public', 'private') loop
    execute format('select count(*) from %s a where %s and not exists (select 1 from %s b where %s)', c.child, c.filled, c.parent, c.same) into bad;
    if bad > 0 then raise exception 'CHECK broken link %', c.conname; end if;
  end loop;
end $$;
${target && target !== manifest.origin ? `-- Another project: pictures must point at its own Storage.
do $$ declare c record; begin
  for c in select table_schema as s, table_name as t, column_name as k from information_schema.columns join information_schema.tables using (table_schema, table_name)
    where table_schema = 'public' and table_type = 'BASE TABLE' and data_type = 'text' and is_generated = 'NEVER' and column_name ~ '(^|_)url$' loop
    execute format('update %I.%I set %I = replace(%I, %L, %L) where %I like %L', c.s, c.t, c.k, c.k, ${lit(manifest.origin + "/storage/")}, ${lit(target + "/storage/")}, c.k, ${lit(manifest.origin + "/storage/%")});
  end loop;
end $$;` : ""}
commit;
`;
}

/** Puts a downloaded backup into a database. Refuses rather than guesses. */
export async function restoreDatabase({ dir, url, manifest, target }) {
  let db = await connect(url);
  try {
    if (!(await db.query("select to_regclass('public.orders') as t")).rows[0].t) {
      say("  Empty database: building the tables and rules first");
      await run("tar", ["-xzf", "migrations.tar.gz"], { cwd: dir });
      for (const f of fs.readdirSync(path.join(dir, "migrations")).filter((x) => x.endsWith(".sql")).sort()) await run("psql", ["-X", "-q", "-1", "-v", "ON_ERROR_STOP=1", "-d", url, "-f", path.join(dir, "migrations", f)]);
    }
    const known = new Set(manifest.tables.map((t) => `${t.schema}.${t.name}`));
    for (const { s, t } of await tablesOf(db)) {
      if (!known.has(`${s}.${t}`) && Number((await db.query(`select count(*) as n from ${quoted(s, t)}`)).rows[0].n) > 0) throw new Safe("This database holds a table that the backup doesn't know, with records in it. Nothing was changed", `${s}.${t}`);
    }
  } finally { await db.end(); }
  await run("pg_restore", ["--data-only", "--no-owner", "--no-privileges", "-f", path.join(dir, "data.sql"), path.join(dir, "database.dump")]);
  fs.writeFileSync(path.join(dir, "restore.sql"), restoreSql(manifest, dir, target));
  try { await run("psql", ["-X", "-q", "-d", url, "-f", path.join(dir, "restore.sql")]); } catch (e) {
    const check = /CHECK (.+)/.exec(e.detail ?? "");
    throw new Safe(`${check ? "The restored copy didn't match the backup" : "The database refused the restore"}. It was undone completely: nothing was changed`, e.detail);
  }
}

/** Downloads one backup and proves each file is exactly what was saved. */
export async function fetchBackup(r2, folder, dir, { verified = true } = {}) {
  const m = await r2.get(`${folder}/manifest.json`);
  if (!m) throw new Safe("That backup isn't in the store");
  const manifest = JSON.parse(m);
  if (verified && !manifest.verified) throw new Safe("That backup never passed its checks, so it won't be restored");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of manifest.files) {
    const b = await r2.get(`${folder}/${f.name}`);
    if (!b) throw new Safe(`A file is missing from the backup: ${f.name}`);
    if (b.length !== f.size || sha256(b) !== f.sha256) throw new Safe(`A file in the backup is damaged: ${f.name}. Use another backup`);
    fs.writeFileSync(path.join(dir, f.name), b);
  }
  return manifest;
}
export const pool = async (items, n, work) => { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await work(q.shift()); })); };
export const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");
export const storageHeaders = (key) => ({ apikey: key, authorization: `Bearer ${key}` });
