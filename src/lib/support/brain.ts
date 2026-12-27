import { splitNote } from "@/lib/notebook";
import "server-only";
import { getCategories, getProducts, getStore, type Product, type Variant } from "@/lib/catalog";
import { quote } from "@/lib/checkout";
import { getClub } from "@/lib/club";
import { rupees } from "@/lib/format";
import { serviceClient } from "@/lib/supabase/service";
import { orderingOpen } from "@/lib/ordering";
import { razorpayReady } from "@/lib/razorpay";
import { hear, normal, unknown, similar, slips, type Heard, type Lang } from "./language";
import { startLookup, visibleOrders } from "./orders";
import type { Session } from "./session";
import type { Card, ProductCard } from "./types";

/* The shop assistant. It is a set of rules over live shop data, not an AI model: it costs nothing to run, sends
   nothing to anyone, and can only say what is written here, in the catalogue, or in answers the shop has approved. */

export type Cart = { items: { variant_id: string; quantity: number }[]; coupon: string | null };
/** What the customer has told us so far in this chat. */
export type Memory = { lang?: Lang; use?: Use; taste?: "light" | "dark"; budget?: number; gift?: boolean; kind?: "honey" | "ghee" | "combo"; asking?: "use" | "taste" | "size" | "coupon" | null; asked?: string[]; shown?: string[]; quantity?: number; misses?: number };
export type Reply = { text: string; cards: Card[]; meta: Record<string, unknown>; memory: Memory };
type Use = "tea" | "milk" | "cook" | "bread" | "daily";
type Say = Record<Lang, string>;

const card = (p: Product): ProductCard => ({ slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, note: p.short_description, soon: p.status === "coming_soon", sizes: p.variants.map((v) => ({ variant_id: v.id, label: v.label, price: v.price_paise, mrp: v.mrp_paise, available: v.available })) });
const show = (items: Product[]): Card => ({ type: "products", items: items.slice(0, 4).map(card) });
const inStock = (p: Product) => p.status !== "coming_soon" && p.variants.some((v) => v.available > 0);
const from = (p: Product) => { const v = p.variants.filter((x) => x.available > 0); return Math.min(...(v.length ? v : p.variants).map((x) => x.price_paise)); };
const isCombo = (p: Product) => p.category.slug === "combos" || p.name.includes("+") || p.contents.length > 0;
const isBasket = (p: Product) => p.contents.length > 2;
/** Null while a place is still being confirmed, so it is never given as an answer. */
const placeOf = (p: Product) => (p.origin && !/confirm|paired/i.test(p.origin) ? p.origin : null);
const short = (label: string) => label.split(" (")[0];
const inside = (p: Product) => p.contents.map((c) => `${c.quantity > 1 ? `${c.quantity} × ` : ""}${c.size_label} ${c.item.name}${c.item.short_description ? `: ${c.item.short_description.toLowerCase()}` : ""}`).join("\n");
const isGhee = (p: Product) => /ghee/i.test(p.name);
const isHoney = (p: Product) => /honey/i.test(p.name) && !isCombo(p);

/** Codes an admin has said the assistant may share, and that work today. */
export async function offers() {
  const now = new Date().toISOString();
  const { data } = await serviceClient().from("coupons").select("code, kind, value, min_order_paise, max_discount_paise, ends_at, usage_limit, used_count, first_order_only, members_only, applies_to").eq("is_active", true).eq("share_in_chat", true);
  return (data ?? []).filter((c) => (!c.ends_at || c.ends_at > now) && (!c.usage_limit || c.used_count < c.usage_limit)).map((c) => ({
    code: c.code as string,
    text: [`${c.kind === "percent" ? `${c.value}%` : rupees(c.value)} off`, c.applies_to !== "all" && `selected ${c.applies_to}`, c.min_order_paise > 0 && `on orders of ${rupees(c.min_order_paise)} or more`, c.max_discount_paise && `up to ${rupees(c.max_discount_paise)}`, c.first_order_only && "first order only", c.members_only && "Harvest Club members only", c.ends_at && `until ${new Date(c.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}`].filter(Boolean).join(", "),
  }));
}

const LINKS = { shop: ["/shop", "Shop everything", "सभी प्रोडक्ट"], cart: ["/cart", "Your cart", "आपका कार्ट"], checkout: ["/checkout", "Check out", "ऑर्डर करें"], shipping: ["/shipping-returns", "Shipping and returns", "डिलीवरी और वापसी"], lab: ["/lab-reports", "Lab reports", "लैब रिपोर्ट"], recipes: ["/recipes", "Recipes", "रेसिपी"], account: ["/account", "Your account", "आपका अकाउंट"], club: ["/harvest-club", "Harvest Club", "Harvest Club"], contact: ["/contact", "Contact form", "संपर्क फ़ॉर्म"] } as const;
/** Buttons that send their text back as the next message. */
const CHIP = {
  explore: { en: "Show me your products", hi: "प्रोडक्ट दिखाइए", hl: "Products dikhao" }, choose: { en: "Help me choose", hi: "चुनने में मदद करें", hl: "Choose karne mein help karo" }, offers: { en: "Any offers?", hi: "कोई ऑफ़र है?", hl: "Koi offer hai?" }, track: { en: "Track my order", hi: "मेरा ऑर्डर ट्रैक करें", hl: "Mera order track karo" }, human: { en: "Talk to a person", hi: "इंसान से बात करनी है", hl: "Insaan se baat karni hai" }, delivery: { en: "How does delivery work?", hi: "डिलीवरी कैसे होती है?", hl: "Delivery kaise hoti hai?" },
  compare: { en: "Compare these", hi: "इनमें क्या फर्क है?", hl: "Inme kya farak hai?" }, compareAll: { en: "Compare all your honeys", hi: "सभी शहद में फर्क बताइए", hl: "Saare honey compare karo" }, combos: { en: "Tell me about your combos and the Big Basket", hi: "कॉम्बो के बारे में बताइए", hl: "Combos ke baare mein batao" }, add: { en: "Add to cart", hi: "कार्ट में डालो", hl: "Cart mein daalo" }, tea: { en: "For tea or coffee", hi: "चाय के लिए", hl: "Chai ke liye" }, milk: { en: "With milk", hi: "दूध के साथ", hl: "Doodh ke saath" }, cook: { en: "For cooking", hi: "खाना बनाने के लिए", hl: "Cooking ke liye" }, bread: { en: "On toast or curd", hi: "ब्रेड या दही पर", hl: "Toast ya dahi par" }, gift: { en: "It's a gift", hi: "गिफ्ट के लिए", hl: "Gift ke liye" },
  light: { en: "Light and floral", hi: "हल्का", hl: "Halka" }, dark: { en: "Dark and rich", hi: "गहरा", hl: "Gehra" },
} satisfies Record<string, Say>;

const TOPICS: [string, (h: Heard) => boolean][] = [
  ["Order tracking", (h) => !!h.orderNumber || wantsTracking(h)], ["Talk to a person", (h) => h.ideas.has("human") || h.ideas.has("angry")], ["Returns and refunds", (h) => ["refund", "returns", "damage", "cancel"].some((i) => h.ideas.has(i))], ["Offers and coupons", (h) => h.ideas.has("coupon")], ["Delivery", (h) => h.ideas.has("delivery")], ["Payment", (h) => h.ideas.has("pay") || h.ideas.has("cod")], ["Purity and lab tests", (h) => h.ideas.has("purity")], ["Health", (h) => h.ideas.has("health") || h.ideas.has("baby")],
  ["Storage and shelf life", (h) => ["storage", "crystal", "shelf"].some((i) => h.ideas.has(i))], ["Ghee", (h) => h.ideas.has("ghee")], ["Price", (h) => h.ideas.has("price") || !!h.budget], ["Choosing honey", (h) => ["honey", "choose", "explore", "want", "gift", "tea", "milk", "cook", "bread", "daily", "light", "dark", "combo", "compare"].some((i) => h.ideas.has(i))],
];
export const topic = (t: string) => { const h = hear(t); return TOPICS.find(([, f]) => f(h))?.[0] ?? "Other"; };
function wantsTracking(h: Heard) {
  const has = (i: string) => h.ideas.has(i);
  if (has("origin") || has("cancel") || (has("honey") && !has("order"))) return false;
  if (/\btrack|\bparcel|\bpackage\b|ट्रैक/.test(h.text)) return true;
  return has("order") && (has("track") || (has("mine") && (has("time") || has("delivery")))) || (has("mine") && has("delivery") && has("time"));
}

const ALIAS: Record<string, string> = { जामुन: "jamun", सिद्र: "sidr", सिडर: "sidr", अकेशिया: "acacia", एकेशिया: "acacia", अकेसिया: "acacia", कश्मीरी: "kashmiri", कश्मीर: "kashmiri", kashmir: "kashmiri", सुंदरबन: "sundarban", सुन्दरबन: "sundarban", sundarbans: "sundarban", बिलोना: "bilona", सरसों: "mustard", sarson: "mustard", गुड़: "jaggery" };
const PLAIN = new Set("raw honey ghee monofloral reserve pure natural organic combo with from premium desi fresh spices single light dark".split(" "));
/** Products the customer named, allowing for a slip of spelling. */
export function named(h: Heard, products: Product[]): Product[] {
  const words = new Set(h.words.map((w) => ALIAS[w] ?? w.replace(/'s$/, "")));
  const singles = products.filter((p) => !isCombo(p));
  const names = singles.map((p) => normal(p.name).split(" ").filter((w) => w.length > 2 && !PLAIN.has(w)));
  const titled = singles.filter((p) => p.tagline && h.text.includes(normal(p.tagline)));
  const hits = titled.length ? titled : singles.filter((_, i) => names[i].some((w) => names.filter((n) => n.includes(w)).length === 1 && (words.has(w) || (w.length >= 5 && [...words].some((x) => x.length >= 5 && x[0] === w[0] && slips(x, w, 1) <= 1)))));
  if (!h.ideas.has("combo") && !(hits.length === 2 && /\+|\band\b|और|\baur\b/.test(h.raw) && h.ideas.has("add"))) return hits;
  const pairs = products.filter((p) => isCombo(p) && hits.length && hits.every((x) => normal(p.name).split(/[ +]+/).some((w) => normal(x.name).split(" ").includes(w) && !PLAIN.has(w))));
  return pairs.length ? pairs : hits;
}

const LIGHT = /light|floral|pale|delicate|mild|clear/i, DARK = /dark|deep|caramel|bold|robust|full-bodied|savoury|herbal/i;
const USES: Record<Use, RegExp> = { tea: /\btea\b|coffee/i, milk: /\bmilk\b/i, cook: /marinade|dressing|cooking|glaze|baking/i, bread: /toast|bread|curd|yogurt|spoon/i, daily: /everyday|daily|easiest/i };
const about = (p: Product) => `${p.short_description ?? ""}. ${splitNote(p.description).story}`;
/** The catalogue's own sentence that fits, so a reason is never made up. */
const because = (p: Product, test?: RegExp) => (test && about(p).split(/(?<=[.!?])\s+|\n+/).find((s) => test.test(s))?.trim()) || p.short_description?.replace(/\.?$/, ".") || "";
function fit(p: Product, m: Memory) {
  let n = p.is_featured ? 0.5 : 0;
  if (m.use && USES[m.use].test(about(p))) n += 3;
  if (m.taste) n += (LIGHT.test(p.short_description ?? "") ? 1 : 0) * (m.taste === "light" ? 3 : -2) + (DARK.test(p.short_description ?? "") ? 1 : 0) * (m.taste === "dark" ? 3 : -2);
  if (m.gift) n += isCombo(p) ? 2.5 : p.badge ? 1 : 0;
  return n;
}

type Ctx = { h: Heard; m: Memory; s: Session; cart: Cart; products: Product[]; cards: Card[]; meta: Record<string, unknown>; human: boolean; guide: boolean; t: (x: Say) => string; info: string; faqs: { question: string; answer: string; keywords: string }[] };
const link = (c: Ctx, ...keys: (keyof typeof LINKS)[]) => c.cards.push({ type: "links", items: keys.map((k) => ({ href: LINKS[k][0], label: LINKS[k][c.h.lang === "hi" ? 2 : 1] })) });
const chips = (c: Ctx, ...keys: (keyof typeof CHIP)[]) => c.cards.push({ type: "replies", items: keys.filter((k) => k !== "human" || c.human).map((k) => c.t(CHIP[k])) });
function person(c: Ctx, reason: string, text: Say): string {
  if (!c.human) { link(c, "contact"); return c.t(text); }
  c.cards.push({ type: "handoff", reason });
  return c.t(text);
}

function recommend(c: Ctx): string {
  const { h, m, t, products } = c, has = (i: string) => h.ideas.has(i);
  const kind = m.kind ?? (m.gift ? undefined : "honey");
  if (kind === "ghee") {
    const g = products.filter(isGhee);
    if (!g.length) { chips(c, "explore"); return t({ en: "We don't have ghee listed right now.", hi: "अभी हमारे यहाँ घी उपलब्ध नहीं है।", hl: "Abhi hamare yahan ghee listed nahi hai." }); }
    c.cards.push(show(g)); m.shown = g.slice(0, 4).map((p) => p.slug);
    return g.some(inStock) ? t({ en: "Here's our ghee.", hi: "यह रहा हमारा घी।", hl: "Yeh raha hamara ghee." }) : g.every((p) => p.status === "coming_soon") ? t({ en: "Our ghee is coming soon. It isn't on sale yet, but here's what we're making.", hi: "हमारा घी जल्द आ रहा है। अभी बिक्री शुरू नहीं हुई है।", hl: "Hamara ghee jaldi aa raha hai. Abhi sale par nahi hai." }) : t({ en: "Our ghee is out of stock at the moment.", hi: "हमारा घी अभी स्टॉक में नहीं है।", hl: "Hamara ghee abhi out of stock hai." });
  }
  let pool = products.filter((p) => p.status !== "coming_soon" && (kind === "combo" ? isCombo(p) : kind === "honey" ? isHoney(p) : isHoney(p) || isCombo(p)));
  if (!pool.length) { link(c, "shop"); return t({ en: "Nothing like that is on sale right now. You can see everything we have here.", hi: "अभी ऐसा कुछ उपलब्ध नहीं है। सब कुछ यहाँ देख सकते हैं।", hl: "Abhi aisa kuch available nahi hai. Sab kuch yahan dekh sakte hain." }); }
  // Ask before suggesting when we know nothing yet, but only if the shop wants that, and never twice.
  const known = m.use || m.taste || m.budget || m.gift || kind === "combo" || has("cheap") || has("premium");
  if (!known && c.guide && !m.asked?.includes("use") && !has("price") && !has("stock")) {
    m.asking = "use"; m.asked = [...(m.asked ?? []), "use"]; chips(c, "tea", "milk", "cook", "bread", "gift");
    return t({ en: "I'd love to help you find yours. What will you mostly use it for?", hi: "ज़रूर, चुनने में मदद करते हैं। आप इसे किसलिए लेना चाहते हैं?", hl: "Zaroor, choose karne mein help karte hain. Aap ise kis liye lena chahte hain?" });
  }
  let note = "";
  if (m.budget) {
    const ok = pool.filter((p) => from(p) <= m.budget!);
    if (ok.length) pool = ok;
    else { const low = [...pool].sort((a, b) => from(a) - from(b))[0]; note = t({ en: `Nothing is within ${rupees(m.budget)}. The closest is ${low.name} at ${rupees(from(low))}.`, hi: `${rupees(m.budget)} के अंदर कुछ नहीं है। सबसे पास ${low.name} है, ${rupees(from(low))} में।`, hl: `${rupees(m.budget)} ke andar kuch nahi hai. Sabse paas ${low.name} hai, ${rupees(from(low))} mein.` }); pool = [low]; }
  }
  const order = (a: Product, b: Product) => Number(inStock(b)) - Number(inStock(a)) || (has("cheap") ? from(a) - from(b) : has("premium") ? from(b) - from(a) : 0) || fit(b, m) - fit(a, m);
  const picks = pool.sort(order).slice(0, m.gift || has("price") || kind === "combo" ? 3 : 2);
  m.shown = picks.map((p) => p.slug); c.cards.push(show(picks));
  const none = inStock(picks[0]) ? "" : t({ en: "It's out of stock right now. Press Notify me on its page, and we'll tell you when it's back.", hi: "यह अभी स्टॉक में नहीं है। इसके पेज पर Notify me दबाएँ, वापस आने पर बता देंगे।", hl: "Yeh abhi out of stock hai. Iske page par Notify me dabaiye, wapas aane par bata denge." });
  if (note) note += none && `\n${none}`;
  if (note) { chips(c, "explore", "human"); return note; }
  const best = picks[0], why = because(best, m.use ? USES[m.use] : m.taste === "light" ? LIGHT : m.taste === "dark" ? DARK : undefined);
  const lead = !m.use && !m.taste && !m.gift && has("cheap") ? t({ en: `Our lowest price is ${best.name}, at ${rupees(from(best))}.`, hi: `सबसे कम दाम ${best.name} का है, ${rupees(from(best))}।`, hl: `Sabse kam price ${best.name} ka hai, ${rupees(from(best))}.` }) : t({ en: m.gift ? `For a gift, I'd start with ${best.name}.` : `I'd go for ${best.name}.`, hi: m.gift ? `गिफ्ट के लिए ${best.name} अच्छा रहेगा।` : `आपके लिए ${best.name} अच्छा रहेगा।`, hl: m.gift ? `Gift ke liye ${best.name} accha rahega.` : `Aapke liye ${best.name} accha rahega.` });
  let ask = "";
  if (c.guide && m.use && !m.taste && !m.gift && !m.asked?.includes("taste") && kind === "honey") { m.asking = "taste"; m.asked = [...(m.asked ?? []), "taste"]; chips(c, "light", "dark", ...(none ? [] : (["add"] as const))); ask = t({ en: "Do you like a light, floral taste or a darker, richer one?", hi: "आपको हल्का स्वाद पसंद है या गहरा?", hl: "Aapko halka taste pasand hai ya gehra?" }); }
  else chips(c, ...(none ? [] : (["add"] as const)), ...(picks.length > 1 ? (["compare"] as const) : []), "offers");
  return [[lead, why].filter(Boolean).join(" "), none, ask].filter(Boolean).join("\n\n");
}

/** The pairs and the basket, with what is inside and whether each can be bought yet. */
function packs(c: Ctx): string | null {
  const { t, m } = c, all = c.products.filter((p) => isCombo(p) && p.contents.length);
  if (!all.length) return null;
  const pairs = all.filter((p) => !isBasket(p)), basket = all.find(isBasket);
  m.shown = all.slice(0, 4).map((p) => p.slug); c.cards.push(show([...(basket ? [basket] : []), ...pairs])); chips(c, "choose", "compareAll");
  const line = (p: Product) => `${p.name}${p.status === "coming_soon" ? t({ en: ", coming soon", hi: ", जल्द आ रहा है", hl: ", jaldi aa raha hai" }) : p.variants[0] ? `, ${p.variants.length > 1 ? p.variants.map((v) => `${v.label} ${rupees(v.price_paise)}`).join(" / ") : rupees(from(p))}${inStock(p) ? "" : t({ en: ", out of stock", hi: ", स्टॉक में नहीं", hl: ", out of stock" })}` : ""}`;
  return [pairs.length ? `${t({ en: `Each combo is two ${pairs[0].contents[0].size_label} jars of different honeys, so you can taste them side by side:`, hi: `हर कॉम्बो में दो अलग शहद के ${pairs[0].contents[0].size_label} के जार होते हैं:`, hl: `Har combo mein do alag honey ke ${pairs[0].contents[0].size_label} jars hote hain:` })}\n${pairs.map(line).join("\n")}` : "",
    basket ? `${line(basket)}\n${t({ en: `It holds ${basket.contents.length} honeys, ${basket.contents[0].size_label} of each:`, hi: `इसमें ${basket.contents.length} शहद हैं, हर एक ${basket.contents[0].size_label}:`, hl: `Isme ${basket.contents.length} honey hain, har ek ${basket.contents[0].size_label}:` })} ${basket.contents.map((x) => x.item.name).join(", ")}.` : ""].filter(Boolean).join("\n\n");
}

function addToCart(c: Ctx, p: Product): string {
  const { h, m, t } = c;
  if (p.status === "coming_soon") { c.cards.push(show([p])); return t({ en: `${p.name} is coming soon, so it can't be ordered yet.`, hi: `${p.name} जल्द आ रहा है, अभी ऑर्डर नहीं हो सकता।`, hl: `${p.name} jaldi aa raha hai, abhi order nahi ho sakta.` }); }
  const open = p.variants.filter((v) => v.available > 0);
  if (!open.length) { chips(c, "explore", "human"); return t({ en: `${p.name} is out of stock right now.`, hi: `${p.name} अभी स्टॉक में नहीं है।`, hl: `${p.name} abhi out of stock hai.` }); }
  m.shown = [p.slug]; m.quantity = h.quantity ?? m.quantity ?? 1;
  const v = h.size ? open.find((x) => normal(x.label).split(/[ +]+/).includes(h.size!)) : open.length === 1 ? open[0] : undefined;
  if (!v) {
    m.asking = "size"; c.cards.push({ type: "replies", items: open.map((x) => x.label) });
    return t({ en: `${h.size ? `We don't have ${h.size} in stock. ` : ""}Which size of ${p.name}?`, hi: `${p.name} का कौन सा साइज़ चाहिए?`, hl: `${p.name} ka kaunsa size chahiye?` });
  }
  const quantity = Math.min(Math.max(m.quantity, 1), 20, v.available), short = quantity < m.quantity;
  m.quantity = undefined; m.asking = null;
  c.cards.push({ type: "add", variant_id: v.id, name: p.name, label: v.label, quantity, price: v.price_paise, image: p.images[0]?.url ?? null });
  return (short ? t({ en: `I can add ${quantity} at most. `, hi: `अधिकतम ${quantity} जोड़ सकते हैं। `, hl: `Maximum ${quantity} add ho sakte hain. ` }) : "") + t({ en: "Press the button and it's in your cart.", hi: "बटन दबाइए, यह आपके कार्ट में आ जाएगा।", hl: "Button dabaiye, yeh aapke cart mein aa jayega." });
}

const sizeLine = (v: Variant, t: Ctx["t"]) => `${v.label}: ${rupees(v.price_paise)}${v.mrp_paise > v.price_paise ? ` (MRP ${rupees(v.mrp_paise)})` : ""}${v.available < 1 ? t({ en: ", out of stock", hi: ", स्टॉक में नहीं", hl: ", out of stock" }) : v.available <= 5 ? t({ en: `, only ${v.available} left`, hi: `, सिर्फ़ ${v.available} बचे हैं`, hl: `, sirf ${v.available} bache hain` }) : ""}`;

const coming = (p: Product, t: Ctx["t"]) => (p.coming_sizes.length ? `\n${t({ en: "Coming soon, price not set yet", hi: "जल्द आ रहे हैं, दाम अभी तय नहीं", hl: "Jaldi aa rahe hain, price abhi tay nahi" })}: ${p.coming_sizes.map(short).join(", ")}` : "");

function productInfo(c: Ctx, p: Product): string {
  const { h, m, t } = c, has = (i: string) => h.ideas.has(i), out: string[] = [];
  const missing = (what: Say) => { c.meta.gap = `${p.name}: ${h.raw.slice(0, 200)}`; return t({ en: `I don't have ${what.en} for ${p.name}.`, hi: `${p.name} के लिए ${what.hi} हमारे पास लिखी नहीं है।`, hl: `${p.name} ke liye ${what.hl} mere paas nahi hai.` }); };
  m.shown = [p.slug];
  if (p.status === "coming_soon") { c.cards.push(show([p])); return `${t({ en: `${p.name} is coming soon and isn't on sale yet.`, hi: `${p.name} जल्द आ रहा है, अभी बिक्री में नहीं है।`, hl: `${p.name} jaldi aa raha hai, abhi sale par nahi hai.` })} ${p.short_description ?? ""}${p.contents.length ? `\n\n${t({ en: "Inside", hi: "इसमें", hl: "Isme" })}:\n${inside(p)}` : ""}`.trim(); }
  if (has("ingredients")) out.push(p.ingredients ? `${t({ en: "Ingredients", hi: "सामग्री", hl: "Ingredients" })}: ${p.ingredients}` : missing({ en: "an ingredient list", hi: "सामग्री की जानकारी", hl: "ingredients ki jankari" }));
  if (has("storage") || has("crystal")) out.push(p.storage_info ?? missing({ en: "storage details", hi: "रखने की जानकारी", hl: "storage ki jankari" }));
  if (has("shelf")) out.push(p.shelf_life ? `${t({ en: "Shelf life", hi: "शेल्फ लाइफ", hl: "Shelf life" })}: ${p.shelf_life}` : missing({ en: "a shelf life", hi: "शेल्फ लाइफ की जानकारी", hl: "shelf life ki jankari" }));
  if (has("origin")) out.push(placeOf(p) ? t({ en: `${p.name} comes from: ${p.origin}.`, hi: `${p.name} यहाँ से आता है: ${p.origin}।`, hl: `${p.name} yahan se aata hai: ${p.origin}.` }) : p.origin && !isCombo(p) ? t({ en: `We're still confirming exactly where ${p.name} is collected, so I won't guess. It will be on its page once we're sure.`, hi: `${p.name} ठीक कहाँ से आता है, इसकी पुष्टि अभी हो रही है, इसलिए अंदाज़ा नहीं लगाएँगे।`, hl: `${p.name} exactly kahan se aata hai, yeh abhi confirm ho raha hai, isliye guess nahi karungi.` }) : missing({ en: "the origin", hi: "मूल स्थान की जानकारी", hl: "origin ki jankari" }));
  if (has("purity")) out.push(purity(c));
  const other = h.size && !p.variants.some((v) => normal(v.label).split(/[ +]+/).includes(h.size!));
  if (has("price") || has("stock") || has("size") || h.size) out.push((other ? t({ en: `We don't have a ${h.size} size. What we have:`, hi: `${h.size} का साइज़ नहीं है। ये उपलब्ध हैं:`, hl: `${h.size} ka size nahi hai. Yeh available hain:` }) + "\n" : "") + p.variants.map((v) => sizeLine(v, t)).join("\n") + coming(p, t));
  if (!out.length && p.contents.length) out.push(`${p.short_description ?? p.name}\n\n${t({ en: "Inside", hi: "इसमें", hl: "Isme" })}:\n${inside(p)}`);
  if (!out.length) out.push(`${about(p).split(/\n+/)[0].replace(/\.\. /, ". ").slice(0, 380)}`);
  c.cards.push(show([p]));
  if (!c.meta.gap && inStock(p)) chips(c, "add", "offers"); else if (c.meta.gap) chips(c, "human");
  return out.join("\n\n");
}

function compare(c: Ctx, items: Product[]): string {
  const { t, m } = c, two = items.slice(0, 4);
  m.shown = two.map((p) => p.slug); c.cards.push(show(two)); chips(c, "choose", "combos");
  return t({ en: two.length > 2 ? `All ${two.length}, side by side:` : "Side by side:", hi: "दोनों साथ में:", hl: "Saath mein dekhiye:" }) + "\n\n" + two.map((p) => [p.tagline ? `${p.name} (${p.tagline})` : p.name, p.short_description, because(p, /good with|best|try it/i) !== `${p.short_description}.` && because(p, /good with|best|try it/i), placeOf(p) && t({ en: `From ${p.origin}`, hi: `${p.origin} से`, hl: `${p.origin} se` }), p.status === "coming_soon" ? t({ en: "Coming soon", hi: "जल्द आ रहा है", hl: "Jaldi aa raha hai" }) : p.variants.map((v) => sizeLine(v, t)).join("; ")].filter(Boolean).join("\n")).join("\n\n");
}

const purity = (c: Ctx) => { link(c, "lab"); return c.t({ en: "The test reports we have are published on our lab reports page, by batch. If the one you want isn't there, our team can tell you.", hi: "हमारे पास जो टेस्ट रिपोर्ट हैं, वे बैच के हिसाब से लैब रिपोर्ट पेज पर हैं। न मिले तो हमारी टीम बता सकती है।", hl: "Jo test reports hain, woh batch ke hisaab se lab reports page par hain. Na mile to hamari team bata sakti hai." }); };

async function policies(c: Ctx): Promise<string[]> {
  const { h, t } = c, has = (i: string) => h.ideas.has(i), out: string[] = [];
  const store = async () => (await getStore()).settings;
  if (has("delivery")) {
    const s = await store(), fee = s.shipping_fee_paise ? rupees(s.shipping_fee_paise) : null, free = s.free_shipping_over_paise ? rupees(s.free_shipping_over_paise) : null;
    out.push(t({ en: `We deliver within India. ${fee ? `Delivery costs ${fee}${free ? `, and it's free from ${free}` : ""}.` : "Delivery is free."}`, hi: `हम भारत में डिलीवरी करते हैं। ${fee ? `डिलीवरी ${fee}${free ? `, और ${free} से ऊपर मुफ़्त` : ""}।` : "डिलीवरी मुफ़्त है।"}`, hl: `Hum India mein deliver karte hain. ${fee ? `Delivery ${fee}${free ? `, aur ${free} se upar free` : ""}.` : "Delivery free hai."}` }));
    if (has("time")) { if (s.dispatch_note) out.push(s.dispatch_note); else { out.push(t({ en: "I don't have a fixed delivery time to promise you. Our team can tell you for your area.", hi: "डिलीवरी में कितने दिन लगेंगे, यह पक्का नहीं बता सकते। आपके इलाके के लिए टीम बता सकती है।", hl: "Kitne din lagenge, yeh pakka nahi bata sakte. Aapke area ke liye team bata sakti hai." })); c.meta.gap = "How long does delivery take?"; chips(c, "human"); } }
    link(c, "shipping");
  }
  if (has("cod") || has("pay")) {
    const s = await store(), open = await orderingOpen(), online = open && razorpayReady(), cod = open && s.cod_enabled, stuck = has("problem");
    const ways = [online && "UPI, cards, net banking", cod && t({ en: "cash on delivery if you're an active Harvest Club member", hi: "कैश ऑन डिलीवरी (Harvest Club के सक्रिय सदस्यों के लिए)", hl: "cash on delivery (active Harvest Club members ke liye)" })].filter(Boolean).join(", ");
    if (stuck) { out.push(t({ en: "Sorry about that. If money left your account but you don't see an order, don't pay again: send it to our team and we'll check. Otherwise, going back to checkout and trying once more is safe.", hi: "माफ़ कीजिए। अगर पैसे कट गए पर ऑर्डर नहीं दिख रहा, तो दोबारा भुगतान न करें, हमारी टीम को बताएँ। वरना चेकआउट पर फिर कोशिश कर सकते हैं।", hl: "Sorry. Agar paise kat gaye par order nahi dikh raha, to dobara pay mat kijiye, hamari team ko bataiye. Warna checkout par phir se try kar sakte hain." })); c.cards.push(c.human ? { type: "handoff", reason: "Payment problem" } : { type: "links", items: [{ href: "/contact", label: "Contact form" }] }); }
    else out.push(ways ? t({ en: `You can pay by ${ways}.${has("cod") && !cod ? " Cash on delivery isn't available right now." : ""}`, hi: `आप ऐसे भुगतान कर सकते हैं: ${ways}।${has("cod") && !cod ? " कैश ऑन डिलीवरी अभी उपलब्ध नहीं है।" : ""}`, hl: `Aap aise pay kar sakte hain: ${ways}.${has("cod") && !cod ? " Cash on delivery abhi available nahi hai." : ""}` }) : t({ en: "Online ordering isn't open yet.", hi: "ऑनलाइन ऑर्डर अभी शुरू नहीं हुए हैं।", hl: "Online ordering abhi shuru nahi hui hai." }));
  }
  if (has("refund") || has("returns")) {
    const s = await store();
    out.push(s.returns_note || t({ en: "If something arrives damaged, leaking or wrong, send us the order number and photos and we'll replace or refund it. Opened honey and ghee can't be taken back, because they're food.", hi: "अगर कुछ टूटा, लीक या गलत आया हो, तो ऑर्डर नंबर और फ़ोटो भेजें, हम बदलेंगे या पैसे लौटाएँगे। खुला शहद या घी वापस नहीं लिया जा सकता।", hl: "Agar kuch toota, leak ya galat aaya ho, to order number aur photo bhejiye, hum replace ya refund karenge. Khula honey ya ghee wapas nahi liya ja sakta." }));
    link(c, "shipping"); chips(c, "human");
  }
  if (has("purity")) out.push(purity(c));
  if (has("crystal")) out.push(t({ en: "Raw honey can turn grainy or solid. That's natural, and it isn't spoiled. Stand the closed jar in warm water, not boiling, and it loosens.", hi: "कच्चा शहद जम सकता है। यह प्राकृतिक है, खराब होना नहीं। बंद जार को गुनगुने पानी में रखें, उबलते में नहीं।", hl: "Raw honey jam sakta hai. Yeh natural hai, kharab hona nahi. Band jar ko gungune paani mein rakhiye, ubalte mein nahi." }));
  else if (has("storage")) out.push(t({ en: "Keep honey at room temperature, away from sunlight, with the lid closed and a dry spoon. It doesn't need a fridge.", hi: "शहद को कमरे के तापमान पर, धूप से दूर, ढक्कन बंद करके रखें। फ्रिज की ज़रूरत नहीं।", hl: "Honey ko room temperature par, dhoop se door, dhakkan band karke rakhiye. Fridge ki zaroorat nahi." }));
  if (has("shelf")) { out.push(t({ en: "The best-before date is printed on the jar you receive. Tell me which product, and I'll check what's listed for it.", hi: "एक्सपायरी तारीख जार पर छपी होती है। प्रोडक्ट का नाम बताएँ तो देख लेते हैं।", hl: "Best before date jar par chhapi hoti hai. Product ka naam bataiye to check karte hain." })); }
  if (has("club")) {
    const k = await getClub(), open = k?.is_open, p = k?.percent_off, r = k && rupees(k.price_paise);
    out.push(open ? t({ en: `The MIDNATURE Harvest Club is ${r} a year, paid once. It doesn't renew by itself. Members get ${p}% off our honeys (or today's price, whichever is lower), cash on delivery, early access to new honey, offers for members, a birthday-month treat and their own membership card. Your price comes off by itself when you're signed in.`, hi: `MIDNATURE Harvest Club की सालाना सदस्यता ${r} है, एक बार भुगतान, अपने-आप रिन्यू नहीं होती। सदस्यों को शहद पर ${p}% छूट (या आज की कीमत, जो कम हो), कैश ऑन डिलीवरी, नए शहद पहले, खास ऑफ़र, जन्मदिन के महीने की छूट और मेंबरशिप कार्ड मिलता है।`, hl: `MIDNATURE Harvest Club ${r} saal ka hai, ek baar payment, apne aap renew nahi hota. Members ko honey par ${p}% off (ya aaj ka price, jo kam ho), cash on delivery, naye honey pehle, special offers, birthday month treat aur membership card milta hai.` }) : t({ en: "The Harvest Club isn't taking new members right now.", hi: "Harvest Club में अभी नए सदस्य नहीं लिए जा रहे।", hl: "Harvest Club mein abhi naye members nahi liye ja rahe." }));
    if (open) link(c, "club");
  }
  if (has("recipe")) { out.push(t({ en: "We have simple recipes with honey and ghee here.", hi: "शहद और घी की आसान रेसिपी यहाँ हैं।", hl: "Honey aur ghee ki aasan recipes yahan hain." })); link(c, "recipes"); }
  if (has("invoice")) { out.push(t({ en: "Your invoice is in your account, under the order. If you ordered without signing in, our team can send it.", hi: "बिल आपके अकाउंट में ऑर्डर के साथ मिलेगा। बिना साइन इन किए ऑर्डर किया हो तो टीम भेज सकती है।", hl: "Bill aapke account mein order ke saath milega. Bina sign in ke order kiya ho to team bhej sakti hai." })); link(c, "account"); }
  if (has("bulk")) out.push(person(c, "Bulk or corporate order", { en: "For bulk or corporate orders, tell our team what you need and how many, and they'll reply.", hi: "थोक या कॉर्पोरेट ऑर्डर के लिए टीम को बताएँ कि क्या और कितना चाहिए।", hl: "Bulk ya corporate order ke liye team ko bataiye ki kya aur kitna chahiye." }));
  return out;
}

async function coupon(c: Ctx): Promise<string> {
  const { h, m, t, cart, s } = c;
  m.asking = null;
  if (h.code) {
    const code = h.code.slice(0, 24);
    if (!cart.items.length) { chips(c, "explore", "choose"); return t({ en: `Your cart is empty, so I can't test ${code} yet. Add something first, then ask me again.`, hi: `कार्ट खाली है, इसलिए ${code} अभी जाँच नहीं सकते। पहले कुछ जोड़ें।`, hl: `Cart khaali hai, isliye ${code} abhi check nahi kar sakte. Pehle kuch add kijiye.` }); }
    const q = await quote(cart.items, code, { user: s.user_id ?? undefined });
    if (q.coupon_error) { chips(c, "offers", "human"); return t({ en: `${code} doesn't work on this cart: ${q.coupon_error}`, hi: `${code} इस कार्ट पर नहीं चल रहा: ${q.coupon_error}`, hl: `${code} is cart par nahi chal raha: ${q.coupon_error}` }); }
    c.cards.push({ type: "coupon", code, text: t({ en: `Saves ${rupees(q.discount)} on your cart`, hi: `आपके कार्ट पर ${rupees(q.discount)} की बचत`, hl: `Aapke cart par ${rupees(q.discount)} ki bachat` }) });
    return t({ en: `Yes, ${code} works. Your total would be ${rupees(q.total)}.`, hi: `हाँ, ${code} चल रहा है। कुल ${rupees(q.total)} होगा।`, hl: `Haan, ${code} chal raha hai. Total ${rupees(q.total)} hoga.` });
  }
  const live = await offers();
  if (!live.length) { chips(c, "explore", "choose"); return t({ en: "There are no coupon codes running right now. If you have one, type it here and I'll check it.", hi: "अभी कोई कूपन नहीं चल रहा। आपके पास कोड हो तो यहाँ लिखें, हम जाँच देंगे।", hl: "Abhi koi coupon nahi chal raha. Aapke paas code ho to yahan likhiye, check kar denge." }); }
  if (cart.items.length) for (const o of live) { const q = await quote(cart.items, o.code, { user: s.user_id ?? undefined }); if (!q.coupon_error && q.discount > 0) { c.cards.push({ type: "coupon", code: o.code, text: t({ en: `Saves ${rupees(q.discount)} on your cart`, hi: `आपके कार्ट पर ${rupees(q.discount)} की बचत`, hl: `Aapke cart par ${rupees(q.discount)} ki bachat` }) }); break; } }
  return t({ en: "Running now:", hi: "अभी ये ऑफ़र चल रहे हैं:", hl: "Abhi yeh offers chal rahe hain:" }) + "\n" + live.map((o) => `${o.code}: ${o.text}`).join("\n");
}

async function track(c: Ctx): Promise<string> {
  const { h, s, t } = c, seen = await visibleOrders(s);
  const hit = h.orderNumber ? seen.find((o) => o.number === h.orderNumber) : seen[0];
  if (hit) {
    c.cards.push({ type: "order", order: hit });
    const more = !h.orderNumber && seen.length > 1 ? t({ en: ` You have ${seen.length} recent orders; this is the newest.`, hi: ` आपके ${seen.length} ऑर्डर हैं, यह सबसे नया है।`, hl: ` Aapke ${seen.length} orders hain, yeh sabse naya hai.` }) : "";
    return t({ en: `Order ${hit.number}: ${hit.stage_label}.`, hi: `ऑर्डर ${hit.number}: ${hit.stage_label}।`, hl: `Order ${hit.number}: ${hit.stage_label}.` }) + more;
  }
  if (h.orderNumber && h.phone) { const r = await startLookup(s, h.orderNumber, h.phone); c.cards.push(...r.cards); return r.text; }
  c.cards.push({ type: "track" });
  return t({ en: "Fill in your order number and phone number here. To keep it private, we email a code to the address on the order.", hi: "अपना ऑर्डर नंबर और फ़ोन नंबर यहाँ भरें। सुरक्षा के लिए ऑर्डर वाले ईमेल पर कोड जाएगा।", hl: "Apna order number aur phone number yahan bhariye. Safety ke liye order wale email par code jayega." });
}

/** The closest approved answer from the shop, if one is close enough. */
function approved(c: Ctx, need: number): string | null {
  let best = { score: 0, text: "" };
  for (const f of c.faqs) { const score = Math.max(similar(c.h.raw, f.question), f.keywords ? similar(c.h.raw, f.keywords) : 0, ...f.keywords.split(",").map((k) => (k.trim().length > 2 && ` ${c.h.text} `.includes(` ${normal(k)} `) ? 0.7 : 0))); if (score > best.score) best = { score, text: f.answer }; }
  if (best.score < need) for (const line of c.info.split(/\n+/)) { const score = line.trim().length > 10 ? similar(c.h.raw, line) * 1.15 : 0; if (score > best.score) best = { score, text: line.trim() }; }
  return best.score >= need ? best.text : null;
}

/** Always plain about being a program, whichever way it is asked. */
function whoAmI(c: Ctx): string { chips(c, "explore", "choose", "track", "human"); return c.t({ en: "I'm MIHI, MIDNATURE's little nature explorer. I notice small wonders and share their stories.\n\nI'm also the shop's automated assistant, not a person. I can help you choose, compare honeys, check offers, track an order, or pass you to our team.", hi: "मैं MIHI हूँ, MIDNATURE की नन्ही प्रकृति-खोजी। मैं छोटी-छोटी अद्भुत चीज़ें देखती हूँ और उनकी कहानियाँ सुनाती हूँ।\n\nमैं इस दुकान की ऑटोमैटिक असिस्टेंट भी हूँ, इंसान नहीं। चुनने, ऑफ़र, ऑर्डर ट्रैक करने या टीम तक पहुँचाने में मदद मिलेगी।", hl: "Main MIHI hoon, MIDNATURE ki nanhi nature explorer. Main chhoti-chhoti khoobsurat cheezein dhoondhti hoon aur unki kahaniyan sunati hoon.\n\nMain is shop ki automatic assistant bhi hoon, insaan nahi. Choose karne, offers, order track karne ya team tak pahunchane mein help milegi." }); }
/** Works out one reply. The order of the checks matters: safety and people first, selling last. */
async function decide(c: Ctx): Promise<string> {
  const { h, m, t, products } = c, has = (i: string) => h.ideas.has(i), any = (...i: string[]) => i.some(has);
  const asking = m.asking; m.asking = null;

  if (h.digits6 && !has("price") && !has("delivery")) { chips(c, "track", "delivery"); return t({ en: "If that's a code we emailed you, enter it in the form, not here. If it's your PIN code: yes, we deliver within India, and checkout confirms your address.", hi: "अगर यह हमारा भेजा हुआ कोड है, तो उसे फ़ॉर्म में भरें, यहाँ नहीं। अगर पिन कोड है: हम भारत में डिलीवरी करते हैं।", hl: "Agar yeh hamara bheja hua code hai, to use form mein bhariye, yahan nahi. Agar PIN code hai: hum India mein deliver karte hain." }); }
  if (has("secret")) return t({ en: "Please don't share passwords, card details, UPI PINs or codes in this chat. We never ask for them here. An order code goes in the form only.", hi: "कृपया पासवर्ड, कार्ड, UPI पिन या OTP यहाँ न लिखें। हम यह कभी नहीं माँगते। ऑर्डर का कोड सिर्फ़ फ़ॉर्म में भरें।", hl: "Please password, card, UPI PIN ya OTP yahan mat likhiye. Hum yeh kabhi nahi maangte. Order ka code sirf form mein bhariye." });
  if (/\b(are|r) (you|u)\b.*\b(real|human|person|bot|robot|ai|machine)\b|(aap|tum) (insaan|bot|robot|real)|(आप|तुम) (इंसान|रोबोट|बॉट)/.test(h.text)) return whoAmI(c);
  if (has("human")) return person(c, "", { en: "Of course. Leave your details and our team will read this chat and reply.", hi: "ज़रूर। अपनी जानकारी दें, हमारी टीम यह चैट पढ़कर जवाब देगी।", hl: "Zaroor. Apni details dijiye, hamari team yeh chat padhkar jawab degi." });
  if (has("baby") && !(has("gift") && !has("honey"))) { chips(c, "choose", "human"); return t({ en: "Honey must never be given to babies under 12 months, not even a little. For an older child, please ask their doctor if you're unsure.", hi: "12 महीने से छोटे बच्चे को शहद बिल्कुल न दें, थोड़ा सा भी नहीं। बड़े बच्चे के लिए संदेह हो तो डॉक्टर से पूछें।", hl: "12 mahine se chhote bacche ko honey bilkul mat dijiye, thoda sa bhi nahi. Bade bacche ke liye doubt ho to doctor se poochhiye." }); }
  if (has("health")) { chips(c, "choose", "explore"); return t({ en: "I can't give health advice or say that honey or ghee treats anything. They're foods, so please ask your doctor. I can help you choose by taste or use.", hi: "हम सेहत की सलाह नहीं दे सकते, न यह कह सकते हैं कि शहद या घी किसी बीमारी का इलाज है। कृपया डॉक्टर से पूछें। स्वाद या उपयोग के हिसाब से चुनने में मदद कर सकते हैं।", hl: "Hum health advice nahi de sakte, na yeh keh sakte hain ki honey ya ghee kisi bimari ka ilaaj hai. Please doctor se poochhiye. Taste ya use ke hisaab se choose karne mein help kar sakte hain." }); }
  if (has("damage")) return person(c, "Damaged or wrong item", { en: "I'm sorry about that. Send your order number and what happened to our team here. They'll ask for photos and put it right with a replacement or refund.", hi: "हमें खेद है। ऑर्डर नंबर और क्या हुआ, यहाँ टीम को बताएँ। वे फ़ोटो माँगेंगे और बदलाव या रिफंड करेंगे।", hl: "Hamein khed hai. Order number aur kya hua, yahan team ko bataiye. Woh photo maangenge aur replace ya refund karenge." });
  if (has("angry")) return person(c, "Complaint", { en: "I'm sorry this hasn't gone well. A person should look at it. Tell our team what happened and they'll reply.", hi: "हमें खेद है। इसे हमारी टीम को देखना चाहिए। बताइए क्या हुआ, वे जवाब देंगे।", hl: "Hamein khed hai. Ise hamari team ko dekhna chahiye. Bataiye kya hua, woh jawab denge." });
  if (has("cancel") && !has("club") || (has("change") && any("order", "mine"))) return person(c, has("cancel") ? "Cancel an order" : "Change an order", { en: "I can't change orders myself. It's possible until the parcel is with the courier, so send this to our team soon with your order number.", hi: "ऑर्डर बदलना या रद्द करना टीम ही कर सकती है, और कूरियर को देने से पहले तक। ऑर्डर नंबर के साथ जल्दी भेजें।", hl: "Order change ya cancel sirf team kar sakti hai, aur courier ko dene se pehle tak. Order number ke saath jaldi bhejiye." });
  if (h.orderNumber || wantsTracking(h)) return track(c);

  const sure = approved(c, 0.66);
  if (sure) return sure;
  if ((h.code && (has("coupon") || asking === "coupon" || h.words.length <= 3 || /code/.test(h.text))) || has("coupon")) return coupon(c);

  // Remember what they've told us, whatever else happens.
  const use = (["tea", "milk", "cook", "bread", "daily"] as const).find(has), taste = has("light") ? "light" : has("dark") ? "dark" : undefined;
  const spec = named(h, products), onlySize = h.size || h.quantity;
  if (use) m.use = use; if (taste) m.taste = taste; if (h.budget) m.budget = h.budget; if (has("gift")) m.gift = true;
  if (any("honey", "ghee", "combo")) m.kind = has("combo") ? "combo" : has("ghee") ? "ghee" : "honey";
  const last = (m.shown ?? []).map((s) => products.find((p) => p.slug === s)).filter((p): p is Product => !!p);

  if (asking === "size" && last[0] && onlySize && !spec.length) return addToCart(c, last[0]);
  if (/first|1st|pehla|पहला/.test(h.text) && last[0] && any("add", "want")) return addToCart(c, last[0]);
  if (/second|2nd|doosra|dusra|दूसरा/.test(h.text) && last[1] && any("add", "want", "yes")) return addToCart(c, last[1]);
  if (/basket|टोकरी/.test(h.text) && !any("combo", "compare", "add", "want") && !/\bmy\b|\bmere\b|\bmeri\b/.test(h.text)) { const b = products.find(isBasket); if (b) return productInfo(c, b); }
  if (has("combo") && !spec.length && !has("compare") && !has("gift") && !h.budget && !any("cheap", "premium", "add")) { const p = packs(c); if (p) return p; }
  if (has("compare") || (spec.length > 1 && !has("add"))) { const items = spec.length > 1 ? spec : last.length > 1 && !/\ball\b|every|saare|sabhi|सभी|सब/.test(h.text) ? last : products.filter((p) => isHoney(p)).slice(0, 4); if (items.length > 1) return compare(c, items); }
  if (has("checkout") || (has("cart") && !has("add"))) {
    if (!c.cart.items.length) { chips(c, "explore", "choose"); return t({ en: "To order: pick a product, press Add to cart, then Check out and enter your address. Your cart is empty just now.", hi: "ऑर्डर के लिए: प्रोडक्ट चुनें, कार्ट में डालें, फिर चेकआउट पर पता भरें। अभी कार्ट खाली है।", hl: "Order ke liye: product chuniye, cart mein daaliye, phir checkout par address bhariye. Abhi cart khaali hai." }); }
    const q = await quote(c.cart.items, c.cart.coupon, { user: c.s.user_id ?? undefined }); link(c, "cart", "checkout");
    return `${t({ en: "In your cart:", hi: "आपके कार्ट में:", hl: "Aapke cart mein:" })}\n${q.lines.map((l) => `${l.quantity} × ${l.name}, ${l.label}: ${rupees(l.gross)}`).join("\n")}\n${t({ en: "Total", hi: "कुल", hl: "Total" })}: ${rupees(q.total)}${q.shipping ? t({ en: ` with ${rupees(q.shipping)} delivery`, hi: ` (${rupees(q.shipping)} डिलीवरी सहित)`, hl: ` (${rupees(q.shipping)} delivery ke saath)` }) : ""}${q.problems.map((p) => `\n${p.message}`).join("")}`;
  }
  if (has("add") || (spec.length === 1 && any("want") && !any("price", "stock", "origin", "ingredients"))) { const p = spec[0] ?? last[0]; if (p) return addToCart(c, p); }
  const asksAbout = any("price", "stock", "origin", "ingredients", "storage", "crystal", "shelf", "size", "purity");
  if (spec.length === 1) return productInfo(c, spec[0]);
  if (last.length === 1 && asksAbout && !any("honey", "ghee", "combo", "delivery", "pay") && (h.words.length <= 6 || /\b(it|this|that|iska|isme|yeh|ye)\b|इस|यह/.test(h.text))) return productInfo(c, last[0]);

  if (last.length > 1 && any("price", "stock") && !h.budget && !any("honey", "ghee", "combo", "cheap", "premium", "delivery", "pay")) { c.cards.push(show(last)); chips(c, "add", "compare"); return last.map((p) => `${p.name}, ${p.status === "coming_soon" ? t({ en: "coming soon", hi: "जल्द आ रहा है", hl: "jaldi aa raha hai" }) : p.variants.map((v) => sizeLine(v, t)).join("; ")}`).join("\n"); }

  const facts = await policies(c);
  if (facts.length) return facts.slice(0, 2).join("\n\n");
  if (has("origin")) { const p = products.filter((x) => placeOf(x) && isHoney(x)); if (p.length) { chips(c, "choose", "explore"); return t({ en: "Where each honey comes from:", hi: "हर शहद कहाँ से आता है:", hl: "Har honey kahan se aata hai:" }) + "\n" + p.slice(0, 8).map((x) => `${x.name}: ${x.origin}`).join("\n") + (products.some((x) => isHoney(x) && !placeOf(x)) ? t({ en: "\nWe're still confirming the exact region for the others.", hi: "\nबाकी की जगह की पुष्टि हो रही है।", hl: "\nBaaki ka region confirm ho raha hai." }) : ""); } }
  if (has("ingredients")) { chips(c, "explore", "human"); return t({ en: "It depends on the product. Tell me which one, and I'll show what's listed.", hi: "यह प्रोडक्ट पर निर्भर है। नाम बताएँ, जो लिखा है वह दिखा देंगे।", hl: "Yeh product par depend karta hai. Naam bataiye, jo likha hai woh dikha denge." }); }
  if (has("bot")) return whoAmI(c);
  if (has("pantry") && !has("honey")) { const p = products.filter((x) => !isHoney(x) && !isCombo(x) && !isGhee(x)); if (p.length) { c.cards.push(show(p)); return p.some(inStock) ? t({ en: "Here's what we have.", hi: "यह देखिए।", hl: "Yeh dekhiye." }) : t({ en: "These are coming soon. They aren't on sale yet.", hi: "ये जल्द आ रहे हैं, अभी बिक्री में नहीं हैं।", hl: "Yeh jaldi aa rahe hain, abhi sale par nahi hain." }); } }
  if (has("explore") && !use && !taste && !h.budget && !any("honey", "ghee", "combo", "choose", "gift")) {
    const cats = await getCategories(), p = [...products].sort((a, b) => Number(inStock(b)) - Number(inStock(a)) || Number(b.is_featured) - Number(a.is_featured)).slice(0, 4);
    m.shown = p.map((x) => x.slug); if (p.length) c.cards.push(show(p)); link(c, "shop"); chips(c, "choose", "offers");
    return t({ en: `We have ${cats.filter((x) => products.some((y) => y.category.id === x.id)).map((x) => x.name).join(", ") || "nothing on sale just yet"}. Some to start with:`, hi: "हमारे कुछ प्रोडक्ट देखिए:", hl: "Hamare kuch products dekhiye:" });
  }
  if (has("place")) { c.meta.gap = h.raw.slice(0, 300); chips(c, "explore", "human"); return t({ en: "I only know about this website, where you can order for delivery within India. Our team can tell you if we sell anywhere else.", hi: "हमें सिर्फ़ इस वेबसाइट की जानकारी है, यहाँ से भारत में डिलीवरी होती है। बाकी टीम बता सकती है।", hl: "Mujhe sirf is website ki jankari hai, yahan se India mein delivery hoti hai. Baaki team bata sakti hai." }); }
  // "Is honey vegetarian?" names honey but isn't asking us to choose one, so don't pretend it is.
  const picking = any("choose", "want", "gift", "cheap", "premium", "price", "stock", "size", "explore") || use || taste || h.budget;
  if (!picking && any("honey", "ghee", "combo") && h.words.length > 2 && unknown(h).length) return approved(c, 0.4) ?? miss(c);
  if (asking === "taste" && has("no") || asking === "use" && (has("no") || h.words.length <= 5) && !h.ideas.size) { m.asked = ["use", "taste"]; m.use ??= "daily"; return recommend(c); }
  if (any("choose", "want", "honey", "ghee", "combo", "gift", "cheap", "premium", "price", "stock", "size") || use || taste || h.budget) return recommend(c);
  if (has("yes") && !has("greet") && last[0]) return addToCart(c, last[0]);
  if (!h.words.length || (has("yes") && !has("greet") && h.words.length <= 2)) { chips(c, "explore", "choose", "offers", "track"); return t({ en: "Great. What would you like to do next?", hi: "ठीक है। अब क्या मदद करें?", hl: "Theek hai. Ab kya help karein?" }); }
  if (has("thanks") || has("bye")) return t({ en: "You're welcome. I'm here if you need anything else.", hi: "आपका स्वागत है। और कुछ चाहिए तो बताइए।", hl: "Aapka swagat hai. Aur kuch chahiye to bataiye." });
  if (has("greet")) { chips(c, "explore", "choose", "offers", "track"); return t({ en: "Hello! I'm MIHI. What can I help you find?", hi: "नमस्ते! मैं MIHI हूँ। क्या मदद करें?", hl: "Namaste! Main MIHI hoon. Kya help karein?" }); }
  if (has("no")) { chips(c, "explore", "track", "human"); return t({ en: "No problem. Anything else I can help with?", hi: "कोई बात नहीं। और कुछ मदद चाहिए?", hl: "Koi baat nahi. Aur kuch help chahiye?" }); }
  if (has("order")) { chips(c, "explore", "track", "human"); return t({ en: "Would you like to place a new order, or check one you've made?", hi: "नया ऑर्डर करना है या पुराने की जानकारी चाहिए?", hl: "Naya order karna hai ya purane ki jankari chahiye?" }); }

  const near = approved(c, 0.4);
  if (near) return near;
  if (has("problem")) return person(c, h.raw.slice(0, 200), { en: "Sorry about that. Tell our team what you see on the screen and they'll help.", hi: "हमें खेद है। स्क्रीन पर क्या दिख रहा है, टीम को बताएँ।", hl: "Sorry. Screen par kya dikh raha hai, team ko bataiye." });
  return miss(c);
}

/** Says so when there is no answer, notes the question for the shop, and offers a person the second time. */
function miss(c: Ctx): string {
  const { h, m, t } = c;
  m.misses = (m.misses ?? 0) + 1; c.meta.gap = h.raw.slice(0, 300);
  if (m.misses >= 2) return person(c, h.raw.slice(0, 200), { en: "I don't have an answer to that either, and I'd rather not guess. Our team can help: send it to them here.", hi: "इसका जवाब भी हमारे पास नहीं है, और अंदाज़ा लगाना ठीक नहीं। टीम को यहाँ भेजें।", hl: "Iska jawab bhi mere paas nahi hai, aur andaza lagana theek nahi. Team ko yahan bhejiye." });
  chips(c, "explore", "choose", "delivery", "track", "human");
  return t({ en: "I don't have an answer to that, so I won't guess. I've noted it for our team. Could you say it another way, or pick one of these?", hi: "इसका जवाब हमारे पास नहीं है, इसलिए अंदाज़ा नहीं लगाएँगे। टीम के लिए लिख लिया है। दूसरे शब्दों में पूछें, या इनमें से चुनें।", hl: "Iska jawab mere paas nahi hai, isliye andaza nahi lagayenge. Team ke liye note kar liya hai. Dusre shabdon mein poochhiye, ya inme se chuniye." });
}

export async function answer(s: Session, message: string, cart: Cart): Promise<Reply> {
  const memory: Memory = { ...(s.context ?? {}) }, h = hear(message, memory.lang);
  memory.lang = h.lang;
  const db = serviceClient();
  const [products, { data: set }, { data: faqs }] = await Promise.all([getProducts(), db.from("chat_settings").select("business_info, human_enabled, guide_enabled").single(), db.from("chat_faqs").select("question, answer, keywords").eq("is_active", true).order("sort_order")]);
  const c: Ctx = { h, m: memory, s, cart, products, cards: [], meta: {}, human: set?.human_enabled ?? false, guide: set?.guide_enabled ?? true, t: (x) => x[h.lang], info: set?.business_info ?? "", faqs: faqs ?? [] };
  const text = await decide(c);
  if (!c.meta.gap) memory.misses = 0;
  // One card of each kind is enough in a small window, quick replies always last.
  const cards = c.cards.filter((x, i) => c.cards.findIndex((y) => y.type === x.type) === i).sort((a, b) => Number(a.type === "replies") - Number(b.type === "replies"));
  return { text, cards, meta: { ...c.meta, understood: !c.meta.gap }, memory };
}

/** For when answering by itself is switched off, or something breaks. */
export function simple(human: boolean): Omit<Reply, "memory"> {
  return { text: human ? "I can still help with these. Or leave a message for our team." : "I can still help with these.", cards: [{ type: "links", items: [{ href: "/shop", label: "Shop everything" }, { href: "/track", label: "Track an order" }, { href: "/shipping-returns", label: "Shipping and returns" }] }, ...(human ? [{ type: "handoff" } as Card] : [])], meta: { simple: true } };
}
