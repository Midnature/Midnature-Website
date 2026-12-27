import "server-only";
import { serviceClient } from "@/lib/supabase/service";

/* Shiprocket's API, for bookings an admin asks for. Field names and answers: apidocs.shiprocket.in.
   Some of its failures come back as "200 OK", so every answer is read, not just its code. */
const env = process.env;
const API = env.SHIPROCKET_API_URL || "https://apiv2.shiprocket.in/v1/external";
export const shiprocketReady = () => Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD);

export class ShiprocketError extends Error {
  /** true when Shiprocket clearly said no; false when we can't tell what happened */
  constructor(message: string, readonly definite: boolean) { super(message); }
}

/* eslint-disable @typescript-eslint/no-explicit-any -- answers are checked field by field where they are used */
let token: { value: string; until: number } | null = null; // kept in this server's memory only
async function signIn() {
  if (token && token.until > Date.now()) return token.value;
  const res = await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD }), signal: AbortSignal.timeout(15000), cache: "no-store" }).catch(() => null);
  if (!res) throw new ShiprocketError("Shiprocket didn't respond. Nothing was booked.", true);
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || typeof j.token !== "string") throw new ShiprocketError(res.status >= 500 ? "Shiprocket is having trouble. Nothing was booked." : "Shiprocket didn't accept the API user's email and password", true);
  token = { value: j.token, until: Date.now() + 24 * 3600e3 };
  return token.value;
}

const said = (j: any): string => {
  const first = j?.errors && typeof j.errors === "object" ? Object.values(j.errors).flat()[0] : null;
  return String(first ?? j?.message ?? j?.response?.data?.awb_assign_error ?? "").replace(/<[^>]*>/g, "").slice(0, 240);
};
async function call(method: "GET" | "POST", path: string, body?: object, again = true): Promise<any> {
  const auth = await signIn();
  let res: Response;
  try { res = await fetch(API + path, { method, headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000), cache: "no-store" }); }
  catch { throw new ShiprocketError("Shiprocket didn't answer in time", false); }
  if (res.status === 401 && again) { token = null; return call(method, path, body, false); }
  const j = await res.json().catch(() => ({}));
  if (res.status === 429) throw new ShiprocketError("Shiprocket is busy. Try again in a minute.", true);
  if (!res.ok) throw new ShiprocketError(said(j) || `Shiprocket answered with error ${res.status}`, res.status < 500);
  return j;
}

export type Parcel = { weight_kg: number; length_cm: number; breadth_cm: number; height_cm: number };
type Order = { created_at: string; email: string; phone: string; payment_method: string; total_paise: number; shipping_address: Record<string, string>; order_items: { product_name: string; variant_label: string; sku: string; hsn_code: string | null; quantity: number; total_paise: number }[] };

/** The name of the pickup address: the one set in Cloudflare, or the only one in the account. */
async function pickupName() {
  if (env.SHIPROCKET_PICKUP_LOCATION) return env.SHIPROCKET_PICKUP_LOCATION;
  const list: any[] = (await call("GET", "/settings/company/pickup"))?.data?.shipping_address ?? [];
  if (list.length === 1) return String(list[0].pickup_location);
  throw new ShiprocketError(list.length ? `Shiprocket has several pickup addresses (${list.map((x) => x.pickup_location).join(", ").slice(0, 120)}). Put the one to use in SHIPROCKET_PICKUP_LOCATION.` : "Add a pickup address in Shiprocket first", true);
}

/** Safe to repeat: the same reference gives back the same Shiprocket order. */
export async function createShiprocketOrder(reference: string, o: Order, p: Parcel) {
  const a = o.shipping_address, phone = (a.phone || o.phone).replace(/\D/g, "").slice(-10);
  if (phone.length !== 10) throw new ShiprocketError("The customer's phone number needs 10 digits", true);
  const [first, ...rest] = a.full_name.trim().split(/\s+/);
  const j = await call("POST", "/orders/create/adhoc", {
    order_id: reference, order_date: new Date(Date.parse(o.created_at) + 19800e3).toISOString().slice(0, 16).replace("T", " "), pickup_location: await pickupName(),
    billing_customer_name: first, billing_last_name: rest.join(" "), billing_address: a.line1.slice(0, 120), billing_address_2: (a.line2 || "").slice(0, 68), billing_city: a.city.slice(0, 30), billing_pincode: a.pincode, billing_state: a.state, billing_country: "India",
    billing_email: o.email, billing_phone: phone, shipping_is_billing: true, comment: (a.instructions || "").slice(0, 200),
    order_items: o.order_items.map((i) => ({ name: `${i.product_name}, ${i.variant_label}`.slice(0, 200), sku: i.sku.slice(0, 50), units: i.quantity, selling_price: Math.round(i.total_paise / i.quantity) / 100, ...(i.hsn_code && { hsn: i.hsn_code }) })),
    payment_method: o.payment_method === "cod" ? "COD" : "Prepaid", sub_total: o.total_paise / 100, // all the customer pays, delivery included: cash collected must match
    weight: p.weight_kg, length: p.length_cm, breadth: p.breadth_cm, height: p.height_cm,
  });
  if (!Number(j.order_id) || !Number(j.shipment_id)) throw new ShiprocketError(said(j) || "Shiprocket didn't create the order", true);
  return { order: Number(j.order_id), shipment: Number(j.shipment_id) };
}

async function bookedAwb(shipment: number) {
  const d = (await call("GET", `/shipments/${shipment}`))?.data;
  return d?.awb ? { awb: String(d.awb), courier: String(d.courier || "Courier") } : null;
}
/** Books the courier Shiprocket recommends. If an answer goes missing it looks before it asks again, so nothing is charged twice. */
export async function assignAwb(shipment: number, repeat: boolean) {
  if (repeat) { const had = await bookedAwb(shipment); if (had) return had; }
  let j: any;
  try { j = await call("POST", "/courier/assign/awb", { shipment_id: shipment }); }
  catch (e) {
    const had = await bookedAwb(shipment).catch(() => null);
    if (had) return had;
    throw e;
  }
  const d = j?.response?.data;
  if (Number(j.awb_assign_status) === 1 && d?.awb_code) return { awb: String(d.awb_code), courier: String(d.courier_name || "Courier") };
  throw new ShiprocketError(Number(j.status_code) === 350 ? "Shiprocket's wallet balance is too low. Recharge it, then press Finish booking." : said(j) || "No courier could be assigned. Check the PIN code and size in Shiprocket.", true);
}

export async function requestPickup(shipment: number) {
  const j = await call("POST", "/courier/generate/pickup", { shipment_id: [shipment] });
  if (Number(j.pickup_status) !== 1 && !j?.response) throw new ShiprocketError(said(j) || "The pickup wasn't booked", true);
  const on = j?.response?.pickup_scheduled_date;
  return typeof on === "string" ? on : on?.date ? String(on.date) : null;
}
export async function labelUrl(shipment: number) {
  const j = await call("POST", "/courier/generate/label", { shipment_id: [shipment] });
  if (Number(j.label_created) === 1 && (env.SHIPROCKET_API_URL ? /^https?:\/\// : /^https:\/\//).test(j.label_url ?? "")) return String(j.label_url);
  throw new ShiprocketError(String(j.response || said(j) || "The label isn't ready yet").slice(0, 200), true);
}
export async function cancelShiprocketOrder(order: number) { await call("POST", "/orders/cancel", { ids: [order] }); }

/** Asks where a parcel is, and saves the answer. */
export async function askWhere(awb: string) {
  const t = (await call("GET", `/courier/track/awb/${encodeURIComponent(awb)}`))?.tracking_data;
  if (Number(t?.track_status) !== 1) {
    if (/cancel/i.test(t?.error ?? "")) return saveNews({ awb, id: 8, status: "Cancelled", at: new Date(), expected: null });
    return { news: false as const, note: "The courier has no updates yet" };
  }
  const now = t.shipment_track?.[0] ?? {}, last = t.shipment_track_activities?.[0];
  return saveNews({ awb, id: Number(t.shipment_status) || 0, status: String(now.current_status || last?.["sr-status-label"] || ""), at: istTime(last?.date) ?? new Date(), expected: t.etd || now.edd || null });
}

/** "2026-12-27 14:05:00" and "27 12 2026 14:05:00" are both Indian time. */
export function istTime(v: unknown): Date | null {
  const s = String(v ?? "").trim(), m = /^(\d{2})[ -](\d{2})[ -](\d{4}) (\d{2}:\d{2}:\d{2})$/.exec(s);
  const d = new Date(`${m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}` : s.replace(" ", "T")}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}
export async function saveNews(n: { awb: string; id: number; status: string; at: Date; expected: string | null }) {
  const at = n.at.getTime() > Date.now() + 300e3 ? new Date() : n.at, day = /^\d{4}-\d{2}-\d{2}/.exec(n.expected ?? "")?.[0];
  const { data, error } = await serviceClient().rpc("shipment_news", { p_awb: n.awb, p_status_id: n.id, p_status: n.status, p_at: at.toISOString(), p_expected: day && day > "2020" ? day : null });
  if (error) throw new Error(error.message);
  const row = (data as { order_id: string; status: string }[] | null)?.[0];
  return { news: true as const, order: row?.order_id ?? null, status: row?.status ?? null };
}
