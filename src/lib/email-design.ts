import { siteUrl } from "@/lib/env";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { date, rupees } from "@/lib/format";

/* How every email looks. Email apps ignore most modern CSS, so this is tables and inline styles. The logo is a PNG, since
   mail apps skip SVG; where pictures are blocked, the name shows in its place. Everything that came from a person goes through esc(). */
const GREEN = "#10342a", GOLD = "#c49a45", INK = "#8a6418", LINE = "#e2ddd0", SAND = "#f9f7f3", MUTED = "#5b6b62";
const SERIF = "Georgia,'Times New Roman',serif", SANS = "Arial,Helvetica,sans-serif";
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const table = (inner: string, style = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${style}">${inner}</table>`;

export const para = (html: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${html}</p>`;
export const heading = (text: string) => `<h2 style="margin:26px 0 10px;font-family:${SERIF};font-size:18px;line-height:1.3;color:${GREEN}">${esc(text)}</h2>`;
export const button = (href: string, text: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px"><tr><td style="border-radius:999px;background:${GREEN}"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">${esc(text)}</a></td></tr></table>`;
export const link = (href: string, text: string) => `<a href="${esc(href)}" style="color:${INK}">${esc(text)}</a>`;
export const notice = (html: string) => table(`<tr><td style="padding:14px 16px;background:#f3e7cf;border-radius:10px;font-size:14px;line-height:1.55">${html}</td></tr>`, "margin:0 0 18px");
/** Pairs such as "Order" and its number. */
export const facts = (rows: [string, string][]) => table(rows.map(([k, v]) => `<tr><td style="padding:7px 12px 7px 0;font-size:14px;color:${MUTED};vertical-align:top;white-space:nowrap">${esc(k)}</td><td align="right" style="padding:7px 0;font-size:14px;font-weight:bold;word-break:break-word">${v}</td></tr>`).join(""), `margin:0 0 18px;border-top:1px solid ${LINE};border-bottom:1px solid ${LINE}`);

/** The frame around every email. `preview` is the grey line inboxes show after the subject. */
export function shell({ title, preview = "", body }: { title?: string; preview?: string; body: string }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(title ?? "MIDNATURE")}</title><style>@media (max-width:480px){.pad{padding-left:20px!important;padding-right:20px!important}.pic{display:none!important}}</style></head><body style="margin:0;padding:0;background:${SAND};color:${GREEN};font-family:${SANS};-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}</div>${table(`<tr><td align="center" style="padding:24px 12px">${table(
    `<tr><td class="pad" style="background:${GREEN};padding:22px 32px;border-bottom:4px solid ${GOLD};"><img src="${siteUrl()}/logo-gold-email.png" width="96" height="96" alt="MIDNATURE" style="display:block;border:0;width:96px;height:96px;font-family:${SERIF};font-size:13px;line-height:20px;font-weight:bold;color:${GOLD}"></td></tr>`
    + `<tr><td class="pad" style="padding:30px 32px 14px;background:#ffffff">${title ? `<h1 style="margin:0 0 16px;font-family:${SERIF};font-size:26px;line-height:1.25;color:${GREEN}">${esc(title)}</h1>` : ""}${body}</td></tr>`
    + `<tr><td class="pad" style="padding:20px 32px 24px;background:#ffffff;border-top:1px solid ${LINE};font-size:13px;line-height:1.6;color:${MUTED}">Questions? Reply to this email or write to ${link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL)}.<br>MIDNATURE</td></tr>`,
    `max-width:600px;border:1px solid ${LINE}`)}</td></tr>`, `background:${SAND}`)}</body></html>`;
}

/** Simple messages are written as plain words. A web address on a line of its own becomes a button. */
const BUTTONS: [string, string][] = [["type=recovery", "Choose a new password"], ["/auth/callback", "Confirm my email"], ["/account/club", "Open my club page"], ["/order/", "Open your order"], ["/products/", "See it in the shop"], ["/admin/", "Open it in the admin"]];
export function plain(text: string) {
  const words = (s: string) => esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${INK};word-break:break-all">${u.includes("/notify/stop") ? "Stop these alerts" : u}</a>`).replace(/\n/g, "<br>");
  return shell({
    preview: text.trim().split(/\n{2,}/).find((p) => !/^Hello\b/.test(p))?.split("\n")[0].replace(/https?:\S+/g, "").slice(0, 120),
    body: text.trim().replace(/\n+MIDNATURE$/, "").split(/\n{2,}/).map((p) => {
      let html = "", rest: string[] = [];
      const flush = () => { if (rest.length) html += para(words(rest.join("\n"))); rest = []; };
      for (const l of p.split("\n")) {
        const name = /^https?:\/\/\S+$/.test(l) && BUTTONS.find(([k]) => l.includes(k))?.[1];
        if (name) { flush(); html += button(l, name); } else rest.push(l);
      }
      flush();
      return html;
    }).join(""),
  });
}

// ------------------------------------------------------------------ orders
export type MailItem = { product_name: string; variant_label: string; quantity: number; unit_price_paise: number; image_url: string | null };
export type MailOrder = {
  id: string; order_number: string; kind: string; status: string; email: string; phone: string; created_at: string; is_test: boolean;
  payment_method: string; payment_status: string; subtotal_paise: number; discount_paise: number; coupon_code: string | null; club_offer: string | null; shipping_paise: number;
  tax_paise: number; gst_applied: boolean; prices_include_gst: boolean; total_paise: number; refunded_paise: number;
  courier: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery_on: string | null;
  shipping_address: { full_name: string; phone?: string; line1: string; line2?: string | null; city: string; state: string; pincode: string; instructions?: string | null };
  order_items: MailItem[]; payments: { method: string; reference: string | null; amount_paise: number; received_at: string }[];
};
/** Paid only when the payment itself is on record, never because the order says so. */
export const isPaid = (o: MailOrder) => o.payments.length > 0 && o.payment_status !== "unpaid";
export const payWords = (o: MailOrder) => (isPaid(o) ? (o.is_test ? "Test payment, no money taken" : o.payment_status === "refunded" ? "Refunded" : o.payment_status === "partially_refunded" ? "Paid, partly refunded" : "Paid") : o.payment_method === "cod" ? "Pay on delivery" : "Not paid");
export const addressLines = (o: MailOrder) => { const a = o.shipping_address; return [a.full_name, a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, a.phone || o.phone].filter(Boolean) as string[]; };
export const totals = (o: MailOrder): [string, string][] => [
  ["Items", rupees(o.subtotal_paise)],
  ...(o.discount_paise > 0 ? [[o.club_offer === "birthday" ? "Harvest Club birthday price" : o.club_offer ? "Harvest Club price" : `Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, `-${rupees(o.discount_paise)}`] as [string, string]] : []),
  ...(o.kind === "membership" ? [] : [["Delivery", o.shipping_paise ? rupees(o.shipping_paise) : "Free"] as [string, string]]),
  ...(o.gst_applied ? [[o.prices_include_gst ? "GST included" : "GST", rupees(o.tax_paise)] as [string, string]] : []),
];
const picture = (src: string | null, site: string) => (src && /^(https:\/\/|\/[^/])/.test(src) ? `<td class="pic" width="68" style="padding:12px 12px 12px 0;border-bottom:1px solid ${LINE}"><img src="${esc(src.startsWith("/") ? site + src : src)}" width="56" height="56" alt="" style="display:block;border-radius:8px;object-fit:cover"></td>` : `<td class="pic" width="0" style="border-bottom:1px solid ${LINE}"></td>`);

/** Products, amounts, payment and address, the same in every order email. */
export function orderDetails(o: MailOrder, site: string) {
  const cell = `padding:12px 0;border-bottom:1px solid ${LINE};font-size:14px;line-height:1.45;vertical-align:top`;
  return heading(o.kind === "membership" ? "Your membership" : "What was ordered")
    + table(o.order_items.map((i) => `<tr>${picture(i.image_url, site)}<td style="${cell}"><strong>${esc(i.product_name)}</strong><br><span style="color:${MUTED}">${esc(i.variant_label)}<br>${i.quantity} &times; ${rupees(i.unit_price_paise)}</span></td><td align="right" style="${cell};white-space:nowrap;font-weight:bold">${rupees(i.unit_price_paise * i.quantity)}</td></tr>`).join(""))
    + table(totals(o).map(([k, v]) => `<tr><td style="padding:5px 0;font-size:14px;color:${MUTED}">${esc(k)}</td><td align="right" style="padding:5px 0;font-size:14px">${v}</td></tr>`).join("")
      + `<tr><td style="padding:10px 0 4px;font-size:16px;font-weight:bold;border-top:1px solid ${LINE}">Total</td><td align="right" style="padding:10px 0 4px;font-size:16px;font-weight:bold;border-top:1px solid ${LINE}">${rupees(o.total_paise)}</td></tr>`
      + `<tr><td style="padding:4px 0;font-size:14px;color:${MUTED}">Payment</td><td align="right" style="padding:4px 0;font-size:14px;font-weight:bold">${esc(payWords(o))}</td></tr>`, "margin:8px 0 0")
    + (o.kind === "membership" ? "" : heading("Delivery address") + para(addressLines(o).map(esc).join("<br>") + (o.shipping_address.instructions ? `<br><span style="color:${MUTED}">Note: ${esc(o.shipping_address.instructions)}</span>` : "")));
}
export const orderText = (o: MailOrder) => [
  `Order ${o.order_number}, ${date(o.created_at)}`,
  o.order_items.map((i) => `${i.quantity} x ${i.product_name}, ${i.variant_label}: ${rupees(i.unit_price_paise * i.quantity)}`).join("\n"),
  [...totals(o), ["Total", rupees(o.total_paise)], ["Payment", payWords(o)]].map(([k, v]) => `${k}: ${v}`).join("\n"),
  o.kind === "membership" ? "" : `Delivery address:\n${addressLines(o).join("\n")}${o.shipping_address.instructions ? `\nNote: ${o.shipping_address.instructions}` : ""}`,
].filter(Boolean).join("\n\n");
/** What we know of the parcel. Nothing is guessed: no courier or number, no line. */
export const parcelFacts = (o: MailOrder): [string, string][] => [
  ...(o.courier ? [["Courier", esc(o.courier)] as [string, string]] : []),
  ...(o.tracking_number ? [["Tracking number", esc(o.tracking_number)] as [string, string]] : []),
  ...(o.estimated_delivery_on ? [["Expected by", date(o.estimated_delivery_on)] as [string, string]] : []),
];
