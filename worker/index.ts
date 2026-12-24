/* The front door on Cloudflare. It keeps finished shop pages for a minute, runs the nightly job, and hands
   everything else to Next.js. Pages that depend on who is looking are never kept. */
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- made by the build, so it may not exist yet
import { default as next } from "../.open-next/worker.js";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- made by the build: the public addresses and keys from the .env files
import { production as built } from "../.open-next/cloudflare/next-env.mjs";
import { projectUrl } from "../src/lib/project-url";

type ExecutionContext = { waitUntil(p: Promise<unknown>): void };
type Env = Record<string, unknown> & { SUPABASE_SECRET_KEY?: string; SITE_URL?: string; NEXT_PUBLIC_SUPABASE_URL?: string; NEXT_PUBLIC_SUPABASE_ANON_KEY?: string; CF_VERSION_METADATA?: { id: string } };

const FRESH = 60; // seconds a page is served as it is
const STALE = 3600; // up to here it is still served once, while a new one is made behind it
const PUBLIC = /^\/(shop|our-story|lab-reports|track|shipping-returns|privacy|terms|cart|recipes(\/[\w-]+)?|collections\/[\w-]+|products\/[\w-]+|sitemap\.xml)?$/;
// What Next.js looks at when it answers a click inside the site.
const SHAPE = ["rsc", "next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch", "next-url"];

type Kept = { at: number; status: number; headers: [string, string][]; body: ArrayBuffer };
const near = new Map<string, Kept>(); // this copy of the Worker
const LIMIT = 80;

async function keyFor(request: Request, url: URL, env: Env) {
  if (request.method !== "GET" || !PUBLIC.test(url.pathname) || request.headers.has("authorization")) return null;
  const extra = [...url.searchParams.keys()].filter((k) => k !== "_rsc" && !/^(utm_|fbclid|gclid)/.test(k));
  if (extra.length) return null;
  const shape = SHAPE.map((h) => request.headers.get(h) ?? "").join("\n");
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(shape));
  const mark = [...new Uint8Array(sum)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  // The version is part of the name: a page from an older build would point at files that are gone.
  return `https://pages.midnature.internal/${env.CF_VERSION_METADATA?.id ?? "1"}${url.pathname}?v=${mark}`;
}
const age = (k: Kept) => (Date.now() - k.at) / 1000;
const reply = (k: Kept, how: string) => new Response(k.body, { status: k.status, headers: [...k.headers, ["x-midnature-cache", how]] });

async function far(key: string): Promise<Kept | null> {
  const r = await (caches as unknown as { default: Cache }).default.match(key).catch(() => undefined);
  if (!r) return null;
  return { at: Number(r.headers.get("x-kept-at")), status: 200, headers: [...r.headers].filter(([h]) => h !== "x-kept-at" && h !== "cf-cache-status" && h !== "age"), body: await r.arrayBuffer() };
}

async function make(key: string, request: Request, env: Env, ctx: ExecutionContext): Promise<Kept> {
  // No cookies, so nothing about one visitor can end up in a page kept for all.
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  const r: Response = await next.fetch(new Request(request.url, { headers }), env, ctx);
  if (r.status !== 200 || r.headers.has("set-cookie")) return { at: 0, status: r.status, headers: [...r.headers] as [string, string][], body: await r.arrayBuffer() };
  const keep = new Headers(r.headers);
  keep.set("cache-control", "public, max-age=0, must-revalidate");
  const page: Kept = { at: Date.now(), status: 200, headers: [...keep] as [string, string][], body: await r.arrayBuffer() };
  if (near.size >= LIMIT) near.delete(near.keys().next().value!);
  near.set(key, page);
  const store = new Headers(keep);
  store.set("cache-control", `public, max-age=${STALE}`);
  store.set("x-kept-at", String(page.at));
  store.delete("vary");
  ctx.waitUntil((caches as unknown as { default: Cache }).default.put(key, new Response(page.body.slice(0), { headers: store })).catch(() => {}));
  return page;
}

/** Renews a sign-in that is about to run out, before the page needs it. It grants nothing: every page, action and
    database row still checks who is asking. */
async function renew(request: Request, url: URL, env: Env): Promise<{ request: Request; set: string[] }> {
  const was = request.headers.get("cookie") ?? "", set: string[] = [];
  const base = env.NEXT_PUBLIC_SUPABASE_URL ?? built.NEXT_PUBLIC_SUPABASE_URL, key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? built.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!/(^|; )sb-[^=]*auth-token/.test(was) || !base || !key || !/^\/(admin|account|checkout|club|order|login|signup|reset-password|api)(\/|$)/.test(url.pathname)) return { request, set };
  const jar = new Map(parseCookieHeader(was).map((c) => [c.name, c.value ?? ""]));
  const db = createServerClient(projectUrl(base), key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value, options }) => { if (value) jar.set(name, value); else jar.delete(name); set.push(serializeCookieHeader(name, value, options)); }),
    },
  });
  await db.auth.getSession().catch((e) => console.error("Sign-in not renewed", e)); // only calls Supabase when it is nearly out
  if (!set.length) return { request, set };
  const headers = new Headers(request.headers);
  headers.set("cookie", [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "));
  return { request: new Request(request, { headers }), set };
}

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/cron")) return new Response("Not found", { status: 404 }); // only the clock below may run it
    if (!env.SITE_URL) process.env.SITE_URL ??= url.origin;

    const key = await keyFor(request, url, env);
    let out: Response;
    if (!key) {
      const { request: asked, set } = await renew(request, url, env);
      out = await next.fetch(asked, env, ctx);
      if (set.length) { out = new Response(out.body, out); set.forEach((c) => out.headers.append("set-cookie", c)); }
    }
    else {
      // Someone who has just changed something in the admin sees it at once.
      const have = /(^|; )mn_fresh=1/.test(request.headers.get("cookie") ?? "") ? null : near.get(key) ?? (await far(key));
      if (have && age(have) < STALE) {
        near.set(key, have);
        const old = age(have) >= FRESH;
        if (old) ctx.waitUntil(make(key, request, env, ctx).catch((e) => console.error("Page refresh failed", e)));
        out = reply(have, old ? "stale" : "hit");
      } else out = reply((await make(key, request, env, ctx)), "miss");
    }
    if (url.hostname.endsWith(".workers.dev")) { out = new Response(out.body, out); out.headers.set("x-robots-tag", "noindex"); } // test address: keep it out of Google
    return out;
  },

  async scheduled(_: unknown, env: Env, ctx: ExecutionContext) {
    const r: Response = await next.fetch(new Request("https://midnature.internal/api/cron/nightly", { headers: { authorization: `Bearer ${env.SUPABASE_SECRET_KEY ?? (built as Env).SUPABASE_SECRET_KEY}` } }), env, ctx);
    const said = await r.text();
    if (!r.ok) throw new Error(`Nightly job failed: ${r.status} ${said.slice(0, 300)}`);
    console.log("Nightly job", said);
  },
};
export default worker;
