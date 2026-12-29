/* The front door on Cloudflare. It hands public shop pages to a kept copy, answers the chat's "anything new?" question,
   runs the nightly job, and passes everything else to Next.js.

   Only ShopPages (below) has a cache in front of it, switched on in wrangler.jsonc. The front door has none, and only
   sends ShopPages the public addresses in PUBLIC, without cookies or sign-ins. So an account, admin, cart, checkout,
   chat or API answer has no way into the cache. */
import { WorkerEntrypoint } from "cloudflare:workers";
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- made by the build, so it may not exist yet
import { default as next } from "../.open-next/worker.js";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- made by the build: the public addresses and keys from the .env files
import { production as built } from "../.open-next/cloudflare/next-env.mjs";
import { projectUrl } from "../src/lib/project-url";

type Shop = { fetch(r: Request, o?: { cache: "no-store" }): Promise<Response>; clear(): Promise<boolean> };
type ExecutionContext = { waitUntil(p: Promise<unknown>): void; exports: { ShopPages: Shop } };
type Env = Record<string, unknown> & { SUPABASE_SECRET_KEY?: string; SITE_URL?: string; NEXT_PUBLIC_SUPABASE_URL?: string; NEXT_PUBLIC_SUPABASE_ANON_KEY?: string };

// A kept page is thrown away the moment something on it changes (clearShop below), so these can be long.
const FRESH = 3600; // seconds a page is served as it is
const STALE = 82800; // for this long after that it is still served, while a new one is made behind it
const PUBLIC = /^\/(shop|honey-guide|harvest-club|our-story|lab-reports|shipping-returns|privacy|terms|recipes(\/[\w-]+)?|collections\/[\w-]+|products\/[\w-]+|sitemap\.xml)?$/;
// Saving anything in the admin clears the kept pages, except on these pages, whose work never shows in the shop.
const HIDDEN = /^\/admin\/(enquiries|expenses|reports|invoices|print|activity|backups|customers|notify|offline-bills|support(?!\/setup))(\/|$)/;
// An order takes jars off the shelf at once. The payment that follows changes no number people see.
const SELLS = /^\/api\/checkout$/;
// What Next.js looks at when it answers a click inside the site.
const SHAPE = ["rsc", "next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch", "next-url"];
const KEY = "mn-key";
// What the shop shows, by its name in the change log. Orders and stock are looked at through the stock table.
const SHOWN = ["products", "product_variants", "product_images", "product_contents", "categories", "coupons", "announcements", "store_settings", "chat_settings", "club_settings", "honey_selections", "recipes", "lab_reports", "reviews", "ugc_videos"];
const TICK = 10; // minutes between the checks below, as in wrangler.jsonc

const hex = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Next.js only answers a click whose _rsc is this sum of its headers (cache-busting-search-param.js in Next.js 16.5). */
const rscFor = async (tree: string, from: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`0,0,${tree},${from}`))).subarray(0, 12))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A click tells Next.js which page it was made on, so that it can leave out what the two pages share. Between two different
    parts of the shop that is always the same: the frame around the page. So all of them ask as if they came from /login, and
    one kept answer serves everybody. Anything else (two products, a refresh, the admin) is null and asks for itself. */
async function fromAnywhere(url: URL, sent: Headers): Promise<{ headers: Headers; rsc: string } | null> {
  const given = sent.get("next-router-state-tree");
  if (sent.get("rsc") !== "1" || !given || sent.has("next-router-prefetch") || sent.has("next-router-segment-prefetch")) return null;
  try {
    const tree = JSON.parse(decodeURIComponent(given)), frame = tree[1]?.children, on = frame?.[1]?.children;
    const plain = (n: unknown[]): boolean => n[2] == null && n[3] == null && Object.entries(n[1] as object).every(([k, v]) => k === "children" && plain(v));
    if (tree[0] !== "" || frame?.[0] !== "(store)" || !Array.isArray(on) || !plain(tree) || on[0] === (url.pathname.split("/")[1] || "__PAGE__")) return null;
    frame[1].children = ["login", { children: ["__PAGE__", {}, null, null, 0] }, null, null, 0];
    const headers = new Headers(sent), as = encodeURIComponent(JSON.stringify(tree));
    headers.set("next-router-state-tree", as); headers.set("next-url", "/login");
    return { headers, rsc: await rscFor(as, "/login") };
  } catch { return null; }
}

/** The same page asked for in the same way always gets the same address, whoever is asking. */
async function publicRequest(request: Request, url: URL, share = true): Promise<Request | null> {
  if (request.method !== "GET" || !PUBLIC.test(url.pathname) || request.headers.has("authorization") || url.searchParams.has(KEY)) return null;
  const extra = [...url.searchParams.keys()].filter((k) => k !== "_rsc" && !/^(utm_|fbclid|gclid)/.test(k));
  if (extra.length) return null;
  const to = new URL(url.pathname, url.origin);
  let rsc = url.searchParams.get("_rsc"), headers = new Headers();
  // Only these headers go along: nothing about the visitor can reach a page that is kept for all.
  for (const h of ["accept", ...SHAPE]) { const v = request.headers.get(h); if (v !== null) headers.set(h, v); }
  const shared = share && rsc !== null ? await fromAnywhere(url, headers) : null;
  if (shared) ({ headers, rsc } = shared);
  if (rsc !== null) to.searchParams.set("_rsc", rsc);
  to.searchParams.set(KEY, (await hex([url.host, ...SHAPE.map((h) => headers.get(h) ?? "")].join("\n"))).slice(0, 24));
  return new Request(to, { headers });
}

/** Draws public pages. Cloudflare keeps the result and answers from it without running this. */
export class ShopPages extends WorkerEntrypoint<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    url.searchParams.delete(KEY);
    if (!this.env.SITE_URL) process.env.SITE_URL ??= url.origin;
    const headers = new Headers(request.headers);
    headers.delete("cookie"); headers.delete("authorization");
    const r: Response = await next.fetch(new Request(url, { headers }), this.env, this.ctx);
    const body = await r.arrayBuffer(); // the whole page first, so half a page is never kept
    const out = new Headers(r.headers);
    out.delete("vary"); // the address already tells the versions apart
    out.set("cache-control", "public, max-age=0, must-revalidate"); // browsers always ask again
    const keep = r.status === 200 && !r.headers.has("set-cookie") && PUBLIC.test(url.pathname);
    out.set("cloudflare-cdn-cache-control", keep ? `public, max-age=${FRESH}, stale-while-revalidate=${STALE}, stale-if-error=${STALE}` : "no-store");
    if (keep) out.set("cache-tag", "shop");
    return new Response(body, { status: r.status, headers: out });
  }
  async clear() { return (await (this.ctx as unknown as { cache?: { purge(o: { tags: string[] }): Promise<{ success?: boolean }> } }).cache?.purge({ tags: ["shop"] }))?.success !== false; }
}

/** The shop has one home, SITE_URL. Carts and sign-ins belong to one address, and emailed links go there, so visitors who
    come by www, .in or plain http are sent to the same page at home. Calls from Razorpay and Shiprocket (/api) work at any address. */
function homeFor(request: Request, url: URL, env: Env): string | null {
  if (!env.SITE_URL || !["GET", "HEAD"].includes(request.method) || url.pathname.startsWith("/api/") || !/(^|\.)midnature\.(com|in)$/.test(url.hostname)) return null;
  const home = new URL(env.SITE_URL);
  return url.hostname === home.hostname && url.protocol === home.protocol ? null : home.origin + url.pathname + url.search;
}

/** Cloudflare allows 25 clearings at once and then 5 a minute, and only says "no" quietly: so look, and try again.
    `twice` is for changes people make: a page that was being drawn from the old data during the first clearing could
    otherwise be kept after it. If every try is refused, the ten-minute check sees the same change and clears again. */
const clearShop = async (ctx: ExecutionContext, twice = true) => {
  let left = twice ? 2 : 1;
  for (const wait of [0, 6000, 8000, 12000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const done = await ctx.exports.ShopPages.clear().catch((e) => { console.error("Kept pages not cleared", e); return false; });
    if (done) console.log("Kept shop pages cleared"); else console.warn("Clearing refused, trying again");
    if (done && --left === 0) return;
  }
  console.error("Kept pages not cleared");
};

/** The safety net. Offers that begin or end by the clock, and changes made in the database itself, pass no admin page. */
async function changedSince(from: Date, to: Date, env: Env): Promise<boolean> {
  const { base, secret } = settings(env), a = from.toISOString(), z = to.toISOString();
  if (!secret) return false;
  if ((to.getTime() + 5.5 * 3600e3) % 864e5 < TICK * 60e3) return true; // a new day in India: the club's choice of the month
  const due = (c: string) => `and(${c}.gte.${a},${c}.lte.${z})`;
  const ask = [
    `audit_log?select=id&at=gte.${a}&entity=in.(${SHOWN.join()})`, `inventory?select=variant_id&updated_at=gte.${a}`, `products?select=id&or=(${due("members_until")})`,
    ...["coupons", "announcements"].map((t) => `${t}?select=id&or=(${due("starts_at")},${due("ends_at")})`),
  ];
  const found = await Promise.all(ask.map(async (q) => {
    const r = await fetch(`${projectUrl(base)}/rest/v1/${q}&limit=1`, { headers: { apikey: secret, ...(secret.startsWith("sb_") ? {} : { authorization: `Bearer ${secret}` }) } });
    const said = await r.text();
    if (!r.ok) throw new Error(`${q.split("?")[0]}: ${r.status} ${said.slice(0, 200)}`);
    return said !== "[]";
  }));
  return found.includes(true);
}

const settings = (env: Env) => ({ base: env.NEXT_PUBLIC_SUPABASE_URL ?? built.NEXT_PUBLIC_SUPABASE_URL, key: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? built.NEXT_PUBLIC_SUPABASE_ANON_KEY, secret: env.SUPABASE_SECRET_KEY ?? (built as Env).SUPABASE_SECRET_KEY });
const jarOf = (request: Request) => new Map(parseCookieHeader(request.headers.get("cookie") ?? "").map((c) => [c.name, c.value ?? ""]));

/** "Has anything changed in this chat?" The answer is only a fingerprint, never a message: when it differs, the browser
    loads the chat the usual way, with every check. Anything unexpected answers with an error, which also makes it load. */
async function chatNews(request: Request, url: URL, env: Env): Promise<Response> {
  const say = (status: number, mark?: string) => Response.json({ mark: mark ?? null }, { status, headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  if (request.method !== "GET") return say(405);
  const { base, key, secret } = settings(env), jar = jarOf(request);
  let r: Response;
  if (url.pathname === "/api/chat/news") {
    // The customer: known by the secret cookie of this chat. Asking also marks them as still here, as loading does.
    const token = jar.get("mn_chat");
    if (!token || token.length > 100 || !secret) return say(401);
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    r = await fetch(`${projectUrl(base)}/rest/v1/chat_sessions?token_hash=eq.${await hex(token)}&last_message_at=gte.${since}&select=status,last_message_at,user_id,support_tickets(number,status)`, { method: "PATCH", headers: { apikey: secret, ...(secret.startsWith("sb_") ? {} : { authorization: `Bearer ${secret}` }), "content-type": "application/json", prefer: "return=representation" }, body: JSON.stringify({ customer_seen_at: new Date().toISOString() }) });
  } else {
    // The team: the database is asked as the signed-in person, so its own rules decide what they may see.
    const parts = [...jar].filter(([n]) => /^sb-[^=]*-auth-token(\.\d+)?$/.test(n)).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })).map(([, v]) => v).join("");
    let access: unknown;
    try { access = JSON.parse(parts.startsWith("base64-") ? new TextDecoder().decode(Uint8Array.from(atob(parts.slice(7).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))) : parts).access_token; } catch { /* not signed in */ }
    if (typeof access !== "string") return say(401);
    const id = url.searchParams.get("id");
    if (id !== null && !/^[0-9a-f-]{36}$/.test(id)) return say(400);
    const what = id ? `id=eq.${id}&select=status,last_message_at,support_tickets(status,assigned_to,note)` : "select=id,status,last_message_at,admin_seen_at,support_tickets(status)&order=last_message_at.desc&limit=100";
    r = await fetch(`${projectUrl(base)}/rest/v1/chat_sessions?${what}`, { headers: { apikey: key, authorization: `Bearer ${access}` } });
  }
  const found = await r.text();
  if (!r.ok || found === "[]") return say(r.ok ? 404 : r.status === 401 ? 401 : 502);
  return say(200, (await hex(found)).slice(0, 24));
}

/** Renews a sign-in that is about to run out, before the page needs it. It grants nothing: every page, action and
    database row still checks who is asking. */
async function renew(request: Request, url: URL, env: Env): Promise<{ request: Request; set: string[] }> {
  const was = request.headers.get("cookie") ?? "", set: string[] = [];
  const { base, key } = settings(env);
  if (!/(^|; )sb-[^=]*auth-token/.test(was) || !base || !key || !/^\/(admin|account|checkout|harvest-club|order|login|signup|reset-password|api)(\/|$)/.test(url.pathname)) return { request, set };
  const jar = jarOf(request);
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
    const home = homeFor(request, url, env);
    if (home) return new Response(null, { status: 301, headers: { location: home, "cache-control": "public, max-age=3600" } }); // for good, so search engines count all four as one

    if (url.pathname === "/api/chat/news" || url.pathname === "/api/admin/chats/news") return chatNews(request, url, env);

    const page = await publicRequest(request, url);
    let out: Response;
    if (page) {
      // Someone who has just changed something in the admin sees it at once.
      const editing = /(^|; )mn_fresh=1/.test(request.headers.get("cookie") ?? "");
      const ask = (r: Request) => (editing ? ctx.exports.ShopPages.fetch(r, { cache: "no-store" }) : ctx.exports.ShopPages.fetch(r));
      out = await ask(page);
      // If the shared way of asking ever stops working after a Next.js update, ask the visitor's own way.
      if (out.status >= 300 && out.status < 400 && request.headers.has("rsc")) out = await ask((await publicRequest(request, url, false)) ?? page);
      out = new Response(out.body, out);
      out.headers.set("x-midnature-cache", (out.headers.get("cf-cache-status") ?? "none").toLowerCase());
      out.headers.set("vary", [...SHAPE, "accept-encoding"].join(", "));
      for (const h of ["cf-cache-status", "cloudflare-cdn-cache-control", "cache-tag", "age"]) out.headers.delete(h);
    } else {
      const { request: asked, set } = await renew(request, url, env);
      out = await next.fetch(asked, env, ctx);
      out = new Response(out.body, out);
      set.forEach((c) => out.headers.append("set-cookie", c));
      if (!out.headers.has("cache-control")) out.headers.set("cache-control", "private, no-store");
      const saved = url.pathname.startsWith("/admin") && !HIDDEN.test(url.pathname) && out.headers.getSetCookie().some((c) => c.startsWith("mn_fresh=1"));
      if (request.method === "POST" && (saved || (SELLS.test(url.pathname) && out.status < 400))) ctx.waitUntil(clearShop(ctx, !!saved));
    }
    if (url.hostname.endsWith(".workers.dev")) out.headers.set("x-robots-tag", "noindex"); // test address: keep it out of Google
    return out;
  },

  async scheduled(event: { cron: string; scheduledTime: number }, env: Env, ctx: ExecutionContext) {
    if (event.cron === "*/10 * * * *") { // the short check
      // Looks back over two checks, so one that failed or never ran is made up for.
      if (await changedSince(new Date(event.scheduledTime - (2 * TICK + 1) * 60e3), new Date(event.scheduledTime), env)) await clearShop(ctx);
      return;
    }
    // Clocks stay as they are when Cloudflare goes back to an earlier version. A later version's clock must not start this.
    if (event.cron !== "30 19 * * *") return;
    const r: Response = await next.fetch(new Request("https://midnature.internal/api/cron/nightly", { headers: { authorization: `Bearer ${env.SUPABASE_SECRET_KEY ?? (built as Env).SUPABASE_SECRET_KEY}` } }), env, ctx);
    const said = await r.text();
    if (!r.ok) throw new Error(`Nightly job failed: ${r.status} ${said.slice(0, 300)}`);
    console.log("Nightly job", said);
    await clearShop(ctx); // held items went back on sale, and club deliveries used some
  },
};
export default worker;
