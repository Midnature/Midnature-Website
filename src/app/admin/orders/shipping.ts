"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { sendStatusEmail, statusEmails } from "@/lib/order-email";
import { dbMessage, type FormState } from "@/lib/server-utils";
import { ShiprocketError, askWhere, assignAwb, cancelShiprocketOrder, createShiprocketOrder, requestPickup, shiprocketReady } from "@/lib/shiprocket";
import { serviceClient } from "@/lib/supabase/service";

/* Nothing here runs by itself: each step is a button an admin presses. The database claims the order first, so two
   presses, two tabs or two admins still make one booking. */
const OFF: FormState = { error: "Shiprocket isn't connected yet. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in Cloudflare." };
const id = (f: FormData) => String(f.get("id") ?? "");
const done = (order: string, ok: string): FormState => { revalidatePath(`/admin/orders/${order}`); return { ok, at: Date.now() }; };
const why = (e: unknown) => { if (e instanceof ShiprocketError) return e.message; console.error("Shiprocket step failed", e); return "Something went wrong here. Try again in a moment."; };

export async function shipOrder(_: FormState, f: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  if (!shiprocketReady()) return OFF;
  const order = id(f), num = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v === "" ? null : /^\d{1,3}(\.\d{1,3})?$/.test(v) && Number(v) > 0 ? Number(v) : NaN; };
  const size = { p_weight: num("weight"), p_length: num("length"), p_breadth: num("breadth"), p_height: num("height") };
  if (Object.values(size).some((v) => Number.isNaN(v))) return { error: "Weight and size should be numbers above zero" };
  if (f.get("retry") !== "1" && Object.values(size).some((v) => v === null)) return { error: "Enter the packed weight and all three sides of the box" };
  const { data: s, error } = await supabase.rpc("admin_begin_shipment", { p_order: order, ...size });
  if (error) return { error: dbMessage(error) };

  const db = serviceClient(), save = (row: object) => db.from("shipments").update({ ...row, updated_at: new Date().toISOString() }).eq("id", s.id);
  let shipment: number | null = s.sr_shipment_id;
  try {
    if (!shipment) {
      const { data: o, error: e } = await db.from("orders").select("created_at, email, phone, payment_method, total_paise, shipping_address, order_items(product_name, variant_label, sku, hsn_code, quantity, total_paise)").eq("id", order).single();
      if (e) throw new Error(e.message);
      const made = await createShiprocketOrder(s.reference, o, { weight_kg: Number(s.weight_kg), length_cm: Number(s.length_cm), breadth_cm: Number(s.breadth_cm), height_cm: Number(s.height_cm) });
      shipment = made.shipment;
      const { error: e2 } = await save({ sr_order_id: made.order, sr_shipment_id: made.shipment });
      if (e2) throw new Error(e2.message);
    }
    const got = await assignAwb(shipment, Boolean(s.sr_shipment_id));
    const { error: e3 } = await db.rpc("shipment_booked", { p_shipment: s.id, p_awb: got.awb, p_courier: got.courier, p_url: `https://shiprocket.co/tracking/${encodeURIComponent(got.awb)}` });
    if (e3) throw new Error(e3.message);
    return done(order, `Booked with ${got.courier}. Now request the pickup and print the label.`);
  } catch (e) {
    const problem = why(e) + (e instanceof ShiprocketError && !e.definite ? ". Press the button again: it checks first, so nothing is booked twice." : "");
    await save({ state: shipment ? "created" : "failed", problem });
    revalidatePath(`/admin/orders/${order}`);
    return { error: problem };
  }
}

async function live(f: FormData) {
  await requireAdmin();
  const { data } = await serviceClient().from("shipments").select("*").eq("order_id", id(f)).neq("state", "cancelled").maybeSingle();
  return data;
}

export async function pickupOrder(_: FormState, f: FormData): Promise<FormState> {
  const s = await live(f);
  if (!shiprocketReady()) return OFF;
  if (s?.state !== "booked") return { error: "Book the courier first" };
  let note: string;
  try { const on = await requestPickup(s.sr_shipment_id); note = on ? `Pickup booked for ${on.slice(0, 10)}` : "Pickup requested"; }
  catch (e) { if (!(e instanceof ShiprocketError) || !/already/i.test(e.message)) return { error: why(e) }; note = s.pickup_note ?? "Pickup already requested"; }
  await serviceClient().from("shipments").update({ pickup_note: note, updated_at: new Date().toISOString() }).eq("id", s.id);
  return done(id(f), note);
}

export async function trackOrder(_: FormState, f: FormData): Promise<FormState> {
  const s = await live(f);
  if (!shiprocketReady()) return OFF;
  if (!s?.awb) return { error: "There is no tracking number yet" };
  try {
    const r = await askWhere(s.awb);
    if (!r.news) return done(id(f), r.note);
    if (r.order && r.status && statusEmails(r.status)) after(() => sendStatusEmail(r.order!, r.status!));
    return done(id(f), "Updated from the courier");
  } catch (e) { return { error: why(e) }; }
}

export async function cancelShipment(_: FormState, f: FormData): Promise<FormState> {
  const s = await live(f);
  if (!s) return { error: "There is no booking to cancel" };
  if (s.sr_order_id) {
    if (!shiprocketReady()) return OFF;
    try { await cancelShiprocketOrder(s.sr_order_id); } catch (e) { return { error: why(e) }; }
  }
  const { error } = await serviceClient().rpc("shipment_cancelled", { p_shipment: s.id });
  if (error) return { error: "Cancelled at Shiprocket, but not saved here. Try again." };
  return done(id(f), "Booking cancelled. The order can be shipped again.");
}
