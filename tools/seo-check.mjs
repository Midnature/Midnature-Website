// Reads the site as a search engine would and lists anything wrong. It only opens public pages.
//   node tools/seo-check.mjs https://midnature.com
const S = (process.argv[2] ?? "https://midnature.com").replace(/\/$/, ""), GH = !!process.env.GITHUB_ACTIONS;
const bad = [], seen = { title: new Map(), description: new Map() }, types = {}, pics = new Set(), links = new Set();
const get = (u, o) => fetch(u, { redirect: "manual", ...o });
const text = (s) => s?.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const meta = (h, k) => text(h.match(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`))?.[1]);
const map = await get(`${S}/sitemap.xml`), xml = await map.text();
const pages = [...xml.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
if (map.status !== 200 || !/xml/.test(map.headers.get("content-type") ?? "") || !pages.length) bad.push("sitemap.xml isn't readable");
for (const m of xml.matchAll(/<image:loc>([^<]+)/g)) pics.add(m[1]);
for (const url of pages) {
  const no = (why) => bad.push(`${new URL(url).pathname}: ${why}`);
  if (!url.startsWith(S)) no(`listed at another address, ${url}`);
  const r = await get(url), h = await r.text();
  if (r.status !== 200) { no(`answers ${r.status}`); continue; }
  const title = text(h.match(/<title>([^<]*)/)?.[1]), description = meta(h, "description"), canonical = h.match(/<link rel="canonical" href="([^"]*)/)?.[1];
  if (!title || title.length > 65) no(`title is ${title?.length ?? 0} letters`);
  if (!description || description.length < 70 || description.length > 165) no(`description is ${description?.length ?? 0} letters`);
  for (const [k, v] of [["title", title], ["description", description]]) { if (seen[k].has(v)) no(`same ${k} as ${seen[k].get(v)}`); seen[k].set(v, new URL(url).pathname); }
  if (canonical?.replace(/\/$/, "") !== url.replace(/\/$/, "")) no(`canonical is ${canonical}`);
  if (/noindex/.test((meta(h, "robots") ?? "") + (r.headers.get("x-robots-tag") ?? ""))) no("tells search engines to stay away");
  if ([...h.matchAll(/<h1[\s>]/g)].length !== 1) no("doesn't have exactly one main heading");
  let last = 1; for (const m of h.matchAll(/<h([1-6])[\s>]/g)) { if (+m[1] > last + 1) { no(`heading ${m[1]} follows ${last}`); break; } last = +m[1]; }
  for (const k of ["og:title", "og:description", "og:url", "og:image", "og:site_name", "twitter:card"]) if (!meta(h, k)) no(`no ${k}`);
  if (meta(h, "og:image")) pics.add(meta(h, "og:image"));
  if (/<img(?![^>]*\balt=)/.test(h)) no("a picture without alt");
  for (const m of h.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) links.add(m[1]);
  for (const m of h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
    try {
      for (const d of [JSON.parse(m[1])].flatMap((x) => x["@graph"] ?? [x])) {
        types[d["@type"]] = (types[d["@type"]] ?? 0) + 1;
        if (d["@type"] === "Product" && !(d.name && d.image?.length && d.offers?.length && d.offers.every((o) => +o.price > 0 && o.priceCurrency === "INR" && o.availability))) no("product facts are incomplete");
        if (d["@type"] === "BreadcrumbList" && d.itemListElement.some((i, n) => i.position !== n + 1 || !i.item.startsWith(S))) no("breadcrumb is wrong");
      }
    } catch { no("facts for search engines can't be read"); }
  }
}
for (const p of links) if (!p.startsWith("/account")) { const r = await get(S + p); if (r.status >= 400) bad.push(`link to ${p} answers ${r.status}`); }
for (const u of pics) { const r = await get(u); if (r.status !== 200) bad.push(`picture ${u} answers ${r.status}`); }
for (const p of ["/login", "/signup", "/cart", "/checkout"]) { const r = await get(S + p), h = await r.text(); if (r.status === 200 && !/noindex/.test((meta(h, "robots") ?? "") + (r.headers.get("x-robots-tag") ?? ""))) bad.push(`${p} may be listed`); }
for (const p of ["/no-such-page", "/products/no-such-honey"]) { const r = await get(S + p); if (r.status !== 404) bad.push(`${p} answers ${r.status}, not 404`); }
const robots = await (await get(`${S}/robots.txt`)).text();
if (!robots.includes(`Sitemap: ${S}/sitemap.xml`) || /Disallow: \/\s*$/m.test(robots)) bad.push("robots.txt is wrong");
if (S === "https://midnature.com") for (const h of ["http://midnature.com", "https://www.midnature.com", "https://midnature.in", "https://www.midnature.in"]) { const r = await get(`${h}/shop`); if (![301, 308].includes(r.status) || r.headers.get("location") !== `${S}/shop`) bad.push(`${h} answers ${r.status} to ${r.headers.get("location")}`); }
const say = `${pages.length} pages, ${links.size} links, ${pics.size} pictures. Facts: ${Object.entries(types).map(([k, n]) => `${k} ${n}`).join(", ")}. Problems: ${bad.length || "none"}`;
console.log(GH ? `::notice title=search::${say}` : say);
bad.slice(0, 40).forEach((b, i) => console.log(GH && i < 9 ? `::error title=search::${b}` : b));
process.exit(bad.length ? 1 : 0);
