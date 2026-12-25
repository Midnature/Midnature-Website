/* node selftest.mjs     needs SCRATCH_DB_URL: a throwaway Postgres where databases may be made and dropped
   Runs the real backup.mjs and restore.mjs through a whole disaster with invented records. The backup store and Supabase
   Storage are played by two small servers in this file, so no key is needed and nothing real is touched. */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect, fingerprint, run, tablesOf } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), sqlDir = path.join(here, "../../supabase"), admin = process.env.SCRATCH_DB_URL;
if (!admin || !/@?(localhost|127\.0\.0\.1)[:/]/.test(admin)) { console.error("SCRATCH_DB_URL must be a throwaway database on this computer"); process.exit(1); }
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const listen = (handler) => new Promise((r) => { const s = http.createServer(async (q, a) => { const b = []; for await (const c of q) b.push(c); handler(q, a, Buffer.concat(b)); }).listen(0, "127.0.0.1", () => r({ s, port: s.address().port })); });
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// the backup store
const kept = new Map();
const r2 = await listen((q, a, b) => {
  const u = new URL(q.url, "http://x"), key = decodeURIComponent(u.pathname).replace(/^\/bucket\/?/, "");
  if (!/^AWS4-HMAC-SHA256 /.test(q.headers.authorization ?? "")) { a.statusCode = 403; return a.end(); }
  if (u.searchParams.has("list-type")) return a.end(`<R><IsTruncated>false</IsTruncated>${[...kept].filter(([k]) => k.startsWith(u.searchParams.get("prefix") ?? "")).map(([k, v]) => `<Contents><Key>${xml(k)}</Key><LastModified>${v.at}</LastModified><Size>${v.b.length}</Size></Contents>`).join("")}</R>`);
  if (q.method === "PUT") kept.set(key, { b, at: new Date().toISOString() });
  else if (q.method === "DELETE") kept.delete(key);
  else if (!kept.has(key)) a.statusCode = 404; else return a.end(kept.get(key).b);
  a.end();
});
// two Supabase projects
const project = async (name) => {
  const files = new Map(), url = new URL(admin); url.pathname = `/${name}`;
  const { s, port } = await listen(async (q, a, b) => {
    const key = decodeURIComponent(new URL(q.url, "http://x").pathname).replace("/storage/v1/object/", "");
    if (q.headers.apikey !== "selftest") { a.statusCode = 403; return a.end(); }
    if (q.method === "POST") { files.set(key, b); return a.end("{}"); }
    if (!files.has(key)) a.statusCode = 404;
    a.end(files.get(key));
  });
  return { name, files, url: url.href, base: `http://127.0.0.1:${port}`, s };
};
const shop = await project("selftest_shop"), stage = await project("selftest_stage");
const env = { ...process.env, SUPABASE_DB_URL: shop.url, SUPABASE_URL: shop.base, SUPABASE_SECRET_KEY: "selftest", STAGING_SUPABASE_DB_URL: stage.url, STAGING_SUPABASE_URL: stage.base, STAGING_SUPABASE_SECRET_KEY: "selftest", R2_ENDPOINT: `http://127.0.0.1:${r2.port}`, R2_ACCOUNT_ID: "x", R2_BUCKET: "bucket", R2_ACCESS_KEY_ID: "x", R2_SECRET_ACCESS_KEY: "x" };
const tool = (...a) => new Promise((r) => { let said = ""; const p = spawn("node", a, { cwd: here, env }); p.stdout.on("data", (d) => (said += d)); p.stderr.on("data", (d) => (said += d)); p.on("close", (code) => r({ code, said })); });
const psql = (db, ...a) => run("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", db.url, ...a], { env: { PGSSLMODE: "disable" } });
const status = () => JSON.parse(kept.get("status/index.json").b.toString());
const marks = async (p) => { const db = await connect(p.url); try { const m = {}; for (const { s, t } of await tablesOf(db)) { const r = (await db.query(fingerprint(s, t))).rows[0]; m[`${s}.${t}`] = `${r.n}:${r.mark}`; } m.accounts = (await db.query("select md5(string_agg(u::text, '' order by id)) as m from auth.users u")).rows[0].m; return m; } finally { await db.end(); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const root = await connect(admin);
try {
  for (const p of [shop, stage]) { await root.query(`drop database if exists ${p.name} with (force)`); await root.query(`create database ${p.name}`); await psql(p, "-f", path.join(sqlDir, "tests/shim.sql")); }
  // An invented shop: catalogue, two people, an order, an offline bill, pictures.
  for (const f of fs.readdirSync(path.join(sqlDir, "migrations")).sort()) await psql(shop, "-1", "-f", path.join(sqlDir, "migrations", f));
  await psql(shop, "-f", path.join(sqlDir, "seed.sql"), "-f", path.join(sqlDir, "reference-catalogue.sql"));
  await psql(shop, "-c", `insert into auth.users (id, email, aud, role, email_confirmed_at, encrypted_password) values ('00000000-0000-0000-0000-00000000000a', 'owner@example.com', 'authenticated', 'authenticated', now(), 'x'), ('00000000-0000-0000-0000-00000000000b', 'asha@example.com', 'authenticated', 'authenticated', now(), 'y');
    insert into public.admin_users values ('00000000-0000-0000-0000-00000000000a');
    select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false);
    select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000001","customer":{"name":"Test buyer अशा"},"payment_method":"cash","lines":[{"name":"Honey","quantity":2,"unit":39900}]}');
    update private.ordering set is_open = true;
    insert into public.orders (order_number, email, phone, status, payment_method, shipping_address, subtotal_paise, total_paise) values ('MN-SELFTEST', 'asha@example.com', '9812345678', 'confirmed', 'cod', '{"full_name":"Asha"}', 39900, 39900);
    update private.ordering set is_open = false;`);
  for (const [bucket, name, type] of [["product-images", "2026/a b.webp", "image/webp"], ["ugc-videos", "2026/film.mp4", "video/mp4"], ["review-images", "2026/r.jpg", "image/jpeg"]]) {
    const b = randomBytes(90000); shop.files.set(`${bucket}/${name}`, b);
    await psql(shop, "-c", `insert into storage.objects (bucket_id, name, metadata) values ('${bucket}', '${name}', '{"mimetype":"${type}","eTag":"\\"${createHash("md5").update(b).digest("hex")}\\""}')`);
  }
  await psql(shop, "-c", `insert into public.ugc_videos (title, video_url, duration_seconds) values ('Film', '${shop.base}/storage/v1/object/public/ugc-videos/2026/film.mp4', 9)`);

  const before = await marks(shop);
  let r = await tool("backup.mjs", "--kind", "manual"); const made = status().runs[0], id = made?.id;
  ok(r.code === 0 && made.status === "verified" && made.files === 3 && made.tables === Object.keys(before).length - 1, `backup made, downloaded again, restored and compared: ${made?.tables} tables, ${made?.files} files${r.code ? `\n${r.said}\n${made?.detail}` : ""}`);
  ok(!/asha|9812345678|selftest@|MN-SELFTEST/i.test(r.said), "the public log names no customer");
  r = await tool("restore.mjs", "--backup", id, "--target", "rehearsal"); ok(r.code === 0, "practice restore into a throwaway database");
  ok(same(before, await marks(shop)), "none of this changed the shop");

  r = await tool("restore.mjs", "--backup", id, "--target", "staging"); const staged = await marks(stage), url = "public.ugc_videos";
  ok(r.code === 0 && Object.keys(before).every((k) => k === url || before[k] === staged[k]), `restore into a second, empty project: every table and account identical${r.code ? `\n${r.said}` : ""}`);
  const sdb = await connect(stage.url), v = (await sdb.query("select video_url from public.ugc_videos")).rows[0]?.video_url, pol = (await sdb.query("select count(*)::int as n from pg_policies where schemaname = 'public'")).rows[0].n, lock = (await sdb.query("select is_open from private.ordering")).rows[0].is_open; await sdb.end();
  ok(v?.startsWith(stage.base) && pol > 30, `addresses of files point at the new project, and its ${pol} access rules are in place`);
  ok(lock === false, "ordering stays locked in the restored copy");
  ok([...shop.files].every(([k, b]) => stage.files.get(k)?.equals(b)), "photos and videos arrive byte for byte");

  // the disaster
  await psql(shop, "-c", "update public.products set name = 'WRONG'; delete from public.product_images"); shop.files.delete("ugc-videos/2026/film.mp4"); await psql(shop, "-c", "delete from storage.objects where bucket_id = 'ugc-videos'");
  const hurt = await marks(shop);
  r = await tool("restore.mjs", "--backup", id, "--target", "production", "--confirm", "yes"); ok(r.code !== 0 && same(hurt, await marks(shop)), "live restore refused without the exact words");
  const dump = [...kept.keys()].find((k) => k.includes(id) && k.endsWith("database.dump")), good = kept.get(dump); const broken = Buffer.from(good.b); broken[broken.length >> 1] ^= 1; kept.set(dump, { ...good, b: broken });
  r = await tool("restore.mjs", "--backup", id, "--target", "production", "--confirm", `RESTORE ${id}`); ok(r.code !== 0 && /damaged/.test(r.said) && same(hurt, await marks(shop)), "a damaged backup is refused and nothing changes"); kept.set(dump, good);
  r = await tool("restore.mjs", "--backup", id, "--target", "production", "--confirm", `RESTORE ${id}`); const after = await marks(shop);
  ok(r.code === 0 && same(before, after) && shop.files.has("ugc-videos/2026/film.mp4"), `the shop is back exactly as it was${r.code ? `\n${r.said}` : ""}`);
  ok(status().restores[0].safety && status().runs.some((x) => x.kind === "safety"), "and the damaged state was saved first");
} finally {
  for (const p of [shop, stage]) { await root.query(`drop database if exists ${p.name} with (force)`); p.s.close(); }
  r2.s.close(); await root.end();
}
console.log(bad ? `${bad} FAILED` : "BACKUP AND RESTORE: ALL GOOD");
process.exit(bad ? 1 : 0);
