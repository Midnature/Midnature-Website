"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { bucketPath } from "@/lib/bucket-path";
import { contrast } from "@/lib/contrast";
import { emailBy, emailFrom, sendEmail, sendEmails } from "@/lib/email";
import { tellWaiting } from "@/lib/notify";
import { sampleEmails, sendRefundEmail, sendStatusEmail, statusEmails } from "@/lib/order-email";
import { toPaise } from "@/lib/format";
import { RazorpayError, createRefund, listRefunds, type RazorpayRefund } from "@/lib/razorpay";
import { dbMessage, type FormState } from "@/lib/server-utils";
import { stateName } from "@/lib/states";
import { serviceClient } from "@/lib/supabase/service";

/* Every action checks for an admin here and runs as that person, so the database checks again and the
   activity log records who did it. */

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (f: FormData, k: string) => text(f, k) || null;
const on = (f: FormData, k: string) => f.get(k) === "on";
const lines = (f: FormData, k: string) => text(f, k).split("\n").map((l) => l.trim()).filter(Boolean);
/** datetime-local is India time here, whatever the server's clock says. */
const when = (f: FormData, k: string) => (text(f, k) ? new Date(text(f, k) + ":00+05:30").toISOString() : null);
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const money = (f: FormData, k: string, name: string) => { const p = toPaise(f.get(k)); if (p === null) throw new Bad(`${name} should be an amount like 499 or 499.50`); return p; };
const moneyOrNull = (f: FormData, k: string, name: string) => (text(f, k) ? money(f, k, name) : null);
const whole = (f: FormData, k: string, name: string) => { const v = text(f, k); if (!v) return null; if (!/^-?\d{1,7}$/.test(v)) throw new Bad(`${name} should be a whole number`); return Number(v); };
class Bad extends Error {}
const refresh = async () => {
  revalidatePath("/", "layout");
  // For two minutes this person skips the kept shop pages, so they see their own change on the shop.
  (await cookies()).set("mn_fresh", "1", { maxAge: 120, path: "/", httpOnly: true, sameSite: "lax" });
};

type Db = Awaited<ReturnType<typeof requireAdmin>>["supabase"];
async function run(ok: string, work: (db: Db) => PromiseLike<{ error: { code?: string; message: string } | null } | void>): Promise<FormState> {
  const { supabase } = await requireAdmin();
  try {
    const r = await work(supabase);
    if (r?.error) return { error: dbMessage(r.error) };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
  await refresh();
  return { ok, at: Date.now() };
}

// -------------------------------------------------------------- orders
export const setOrderStatus = async (_: FormState, f: FormData) =>
  run("Order updated", async (db) => {
    const url = text(f, "tracking_url");
    if (url && !/^https?:\/\//.test(url)) throw new Bad("The tracking link should start with https://");
    const status = text(f, "status"), r = await db.rpc("admin_set_order_status", { p_order: text(f, "id"), p_status: status, p_courier: text(f, "courier"), p_tracking: text(f, "tracking"), p_tracking_url: url, p_note: text(f, "note"), p_estimated: orNull(f, "estimated") });
    if (!r.error && statusEmails(status)) after(() => sendStatusEmail(text(f, "id"), status));
    return r;
  });
export const cancelOrder = async (_: FormState, f: FormData) => run("Order cancelled", async (db) => {
  const { count } = await db.from("shipments").select("id", { count: "exact", head: true }).eq("order_id", text(f, "id")).neq("state", "cancelled").not("sr_order_id", "is", null);
  if (count) throw new Bad("A courier is booked for this order. Cancel the booking first, in the Shiprocket box.");
  const r = await db.rpc("admin_cancel_order", { p_order: text(f, "id"), p_reason: text(f, "reason"), p_restock: text(f, "stock") !== "damaged" });
  if (!r.error) after(() => sendStatusEmail(text(f, "id"), "cancelled"));
  return r;
});
export const recordPayment = async (_: FormState, f: FormData) => run("Payment recorded and receipt issued", async (db) => { const r = await db.rpc("admin_record_payment", { p_order: text(f, "id"), p_method: text(f, "method"), p_reference: text(f, "reference") }); if (!r.error) after(() => sendStatusEmail(text(f, "id"), "payment")); return r; });

/** Matches what Razorpay says about a refund to our own record of it. */
async function settleRefund(id: string, r: RazorpayRefund) {
  const db = serviceClient();
  if (r.status === "processed") { const x = await db.rpc("finish_refund", { p_refund: id, p_reference: r.id }); if (!x.error) after(() => sendRefundEmail(id)); return x; }
  if (r.status === "failed") return db.rpc("fail_refund", { p_refund: id, p_message: "Razorpay couldn't complete the refund" });
  return db.from("refunds").update({ reference: r.id }).eq("id", id);
}

export async function refundOrder(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const order = text(f, "id"), how = text(f, "method");
  const byAmount = text(f, "mode") === "amount";
  const items = [...f.entries()].filter(([k, v]) => k.startsWith("qty:") && Number(v) > 0).map(([k, v]) => ({ item_id: k.slice(4), quantity: Number(v), condition: text(f, "cond:" + k.slice(4)) || "none" }));
  const amount = byAmount ? toPaise(f.get("amount")) : null;
  if (byAmount && !amount) return { error: "Enter the amount to refund" };
  const { data: r, error } = await db.rpc("admin_begin_refund", { p_order: order, p_lines: items, p_delivery: on(f, "delivery"), p_amount: amount, p_method: how, p_reason: text(f, "reason") });
  if (error) return { error: dbMessage(error) };
  await refresh();
  if (how !== "razorpay") {
    const { error } = await db.rpc("finish_refund", { p_refund: r.id, p_reference: text(f, "reference") });
    if (!error) after(() => sendRefundEmail(r.id));
    return error ? { error: dbMessage(error) } : { ok: "Refund recorded and credit note issued", at: Date.now() };
  }
  const { data: pay } = await db.from("payments").select("reference").eq("order_id", order).eq("method", "razorpay").single();
  try {
    const rz = await createRefund(pay!.reference, r.amount, r.id);
    const { error } = await settleRefund(r.id, rz);
    if (error) throw new Error(error.message);
    return rz.status === "failed" ? { error: "Razorpay couldn't complete the refund. Nothing was returned." } : { ok: rz.status === "processed" ? "Refunded through Razorpay and credit note issued" : "Razorpay is processing the refund. The credit note follows when it finishes.", at: Date.now() };
  } catch (e) {
    if (e instanceof RazorpayError && e.definite) {
      await serviceClient().rpc("fail_refund", { p_refund: r.id, p_message: `${e.message} (${e.code})` });
      return { error: `Razorpay refused the refund: ${e.message}. Nothing was sent back.${/balance|invalid request/i.test(e.message) ? " This happens when your Razorpay balance is lower than the refund, because fees come off each payment. Check Balances in Razorpay, then try again or refund a smaller amount." : ""}` };
    }
    console.error("Refund uncertain", e);
    return { error: "Razorpay didn't give a clear answer. Use Check with Razorpay on this refund before trying again, so nobody is refunded twice." };
  }
}

export async function checkRefund(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const { data: r } = await db.from("refunds").select("id, order_id, status, created_at").eq("id", text(f, "id")).single();
  if (r?.status !== "pending") return { ok: "This refund is already settled" };
  const { data: pay } = await db.from("payments").select("reference").eq("order_id", r.order_id).eq("method", "razorpay").single();
  try {
    const found = (await listRefunds(pay!.reference)).items.find((x) => x.notes?.refund_id === r.id || x.receipt === r.id);
    if (!found) {
      if (Date.now() - Date.parse(r.created_at) < 5 * 60e3) return { error: "Razorpay has no record of it yet. Check again in five minutes." };
      await serviceClient().rpc("fail_refund", { p_refund: r.id, p_message: "Razorpay never received it" });
      await refresh();
      return { ok: "Razorpay never received this refund, so it has been undone. You can refund again." };
    }
    const { error } = await settleRefund(r.id, found);
    await refresh();
    return error ? { error: dbMessage(error) } : { ok: `Razorpay says: ${found.status}`, at: Date.now() };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// ------------------------------------------------------- offline bills
const billSchema = z.object({
  id: z.uuid(), replaces: z.uuid().nullable(), gst: z.boolean(), gst_included: z.boolean(), discount_kind: z.enum(["none", "percent", "fixed"]), discount_value: z.number().min(0).max(1e9),
  customer: z.object({
    name: z.string().trim().min(2, "Enter the customer's name").max(120), phone: z.string().transform((v) => v.replace(/\D/g, "").replace(/^(?:0|91)(?=\d{10}$)/, "")).pipe(z.string().regex(/^(\d{10})?$/, "The phone number should have 10 digits")),
    email: z.union([z.literal(""), z.email("That email address isn't complete").max(200)]), line1: z.string().max(200), line2: z.string().max(200), city: z.string().max(80), pincode: z.string().regex(/^([1-9]\d{5})?$/, "The PIN code should have 6 digits"),
    state_code: z.string().refine((v) => !v || stateName(v), "Choose the state"), business: z.string().max(160), gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "That GSTIN isn't in the right format"),
  }),
  payment_method: z.enum(["cash", "upi", "card", "bank_transfer", "other"]), payment_status: z.enum(["paid", "unpaid"]), payment_reference: z.string().max(80), note: z.string().max(300),
  lines: z.array(z.object({ name: z.string().trim().min(1, "Every item needs a name").max(140), label: z.string().max(60), hsn: z.string().trim().regex(/^(\d{4,8})?$/, "An HSN code has 4 to 8 digits"), quantity: z.number().int().min(1).max(10000), unit: z.number().int().min(0).max(1e8), rate: z.number().min(0).max(100) })).min(1, "Add at least one item").max(60),
});
/** The database works out every total again and gives the number. */
export async function createOfflineBill(input: z.input<typeof billSchema>): Promise<{ id?: string; error?: string }> {
  const { supabase: db } = await requireAdmin();
  const d = billSchema.safeParse(input);
  if (!d.success) return { error: d.error.issues[0].message };
  const { data, error } = await db.rpc("admin_create_offline_bill", { p: { ...d.data, customer: { ...d.data.customer, state: stateName(d.data.customer.state_code) } } });
  return error ? { error: dbMessage(error) } : { id: data as string };
}
export async function updateOfflineBill(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const { error } = await db.rpc("admin_update_offline_bill", { p_id: text(f, "id"), p_action: text(f, "do"), p_method: orNull(f, "method"), p_text: text(f, "text") });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/admin/offline-bills", "layout");
  return { ok: "Updated", at: Date.now() };
}

// ----------------------------------------------- Notify Me and email
export async function deleteAlert(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const { error } = await db.from("product_alerts").delete().eq("product_id", text(f, "product")).eq("email", text(f, "email"));
  revalidatePath("/admin/notify");
  return error ? { error: dbMessage(error) } : null;
}
export async function tellPeople(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const r = await tellWaiting(text(f, "product"));
  revalidatePath("/admin/notify");
  if (r.why) return { error: r.why };
  return r.failed ? { error: `${r.sent} sent, ${r.failed} not sent. The reasons are in Settings, under Email.` } : { ok: `${r.sent} emailed`, at: Date.now() };
}
/** To the admin's own address, so what they see is what really happened. */
export async function testEmail(): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!emailBy()) return { error: "No email service is connected yet, so nothing was sent." };
  const ok = await sendEmail({ kind: "test", to: user.email!, subject: "MIDNATURE email is working", text: `Hello,\n\nThis is a test from your website. It was sent from ${emailFrom()}.\n\nMIDNATURE` });
  revalidatePath("/admin/settings");
  return ok ? { ok: `Accepted for ${user.email}. Check that it arrives, and look in spam too.`, at: Date.now() } : { error: "It wasn't sent. The reason is in the list below." };
}

/** One of each order email, about an order that doesn't exist. To the admin's own address only. */
export async function sampleEmail(): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!emailBy()) return { error: "No email service is connected yet, so nothing was sent." };
  const done = await sendEmails(sampleEmails(user.email!)), n = done.filter(Boolean).length;
  revalidatePath("/admin/settings");
  return n === done.length ? { ok: `${n} samples accepted for ${user.email}`, at: Date.now() } : { error: "They weren't sent. The reason is in the list below." };
}

// ------------------------------------------------------------ products
const productSchema = z.object({
  id: z.uuid().nullish(), name: z.string().trim().min(2, "Give the product a name").max(140), slug: z.string().trim(), category_id: z.uuid("Choose a category"), brand: z.string().trim().max(80),
  short_description: z.string().trim().max(240, "Keep the short description under 240 characters"), description: z.string().trim().max(8000), ingredients: z.string().trim().max(2000), storage_info: z.string().trim().max(2000), shelf_life: z.string().trim().max(300),
  badge: z.string().trim().max(24), origin: z.string().trim().max(60), club_only: z.boolean(), status: z.enum(["active", "draft", "out_of_stock", "coming_soon"]), is_featured: z.boolean(), sort_order: z.number().int(),
  hsn_code: z.string().trim().regex(/^(\d{4,8})?$/, "An HSN code has 4 to 8 digits"), gst_rate: z.number().min(0).max(100).nullable(), seo_title: z.string().trim().max(120), seo_description: z.string().trim().max(320), video_url: z.string().max(600).nullable(),
  tagline: z.string().trim().max(40), highlights: z.array(z.string().trim().min(1).max(120)).max(6, "Use up to 6 highlights"), story_image_url: z.string().max(600).nullable(),
  contents: z.array(z.object({ item_id: z.uuid("Choose a product for each item inside"), size_label: z.string().trim().min(1, "Say what size each item inside is").max(40), quantity: z.number().int().min(1).max(20) })).max(12),
  images: z.array(z.object({ url: z.string().min(1).max(600), alt: z.string().trim().max(200) })).max(5, "Use up to 5 images"),
  variants: z.array(z.object({ id: z.uuid().nullish(), label: z.string().trim().min(1, "Every size needs a name, such as 500 g").max(40), sku: z.string().trim().min(1, "Every size needs a SKU").max(40), mrp_paise: z.number().int().positive("Enter an MRP for every size").nullable(), selling_price_paise: z.number().int().positive("Enter a selling price for every size").nullable(),
    discount_kind: z.enum(["none", "percent", "fixed"]), discount_value: z.number().int().min(0), weight_grams: z.number().int().positive().nullable(), low_stock_at: z.number().int().min(0), stock_change: z.number().int().min(-999999).max(999999), is_active: z.boolean() })).max(20),
});
export type ProductInput = z.input<typeof productSchema>;

export async function saveProduct(input: ProductInput): Promise<{ id?: string; error?: string }> {
  const { supabase: db } = await requireAdmin();
  const d = productSchema.safeParse(input);
  if (!d.success) return { error: d.error.issues[0].message };
  const p = { ...d.data, slug: slugify(d.data.slug || d.data.name) };
  if (!p.slug) return { error: "Add a web address using English letters" };
  if (p.variants.some((v) => v.is_active && (!v.mrp_paise || !v.selling_price_paise))) return { error: "A size needs its MRP and selling price before it goes on sale" };
  if (new Set(p.contents.map((c) => c.item_id)).size < p.contents.length) return { error: "List each product inside only once, and use the quantity" };
  if (p.status === "active" && !p.variants.length) return { error: "Add at least one size before publishing" };
  const before = p.id ? await db.from("products").select("video_url, story_image_url, product_images(url)").eq("id", p.id).single() : null;
  const { data, error } = await db.rpc("admin_save_product", { p });
  if (error) return { error: dbMessage(error) };
  if (before?.data) await tidyMedia(db, [before.data.video_url, before.data.story_image_url, ...before.data.product_images.map((i) => i.url)], [p.video_url, p.story_image_url, ...p.images.map((i) => i.url)]);
  await refresh();
  return { id: data };
}

/** Deletes uploaded files that were taken off a product, unless a copy of it still uses them. */
async function tidyMedia(db: Db, old: (string | null)[], now: (string | null)[]) {
  for (const url of old.filter((u): u is string => !!u && !now.includes(u))) {
    const m = /\/storage\/v1\/object\/public\/(product-images|product-videos)\/(.+)$/.exec(url);
    if (!m) continue;
    const [a, b, c] = await Promise.all([db.from("product_images").select("id", { count: "exact", head: true }).eq("url", url), db.from("products").select("id", { count: "exact", head: true }).eq("video_url", url), db.from("categories").select("id", { count: "exact", head: true }).eq("image_url", url)]);
    if ((await db.from("products").select("id", { count: "exact", head: true }).eq("story_image_url", url)).count) continue;
    if (!a.count && !b.count && !c.count) await db.storage.from(m[1]).remove([m[2], m[2].replace(/-l\.webp$/, "-s.webp")].map(decodeURIComponent));
  }
}

export async function duplicateProduct(f: FormData) {
  const { supabase: db } = await requireAdmin();
  const { data: p } = await db.from("products").select("*, product_images(url, alt, sort_order), product_variants(*)").eq("id", text(f, "id")).single();
  if (!p) return;
  const tag = Date.now().toString(36).slice(-4);
  const { data, error } = await db.rpc("admin_save_product", { p: { ...p, id: null, name: `${p.name} (copy)`.slice(0, 140), slug: `${p.slug}-copy-${tag}`, status: "draft", is_featured: false, images: p.product_images.sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order), variants: p.product_variants.map((v: { sku: string }) => ({ ...v, id: null, sku: `${v.sku}-${tag.toUpperCase()}` })) } });
  if (error) throw new Error(error.message);
  redirect(`/admin/products/${data}`);
}
export async function removeProduct(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const { error } = await db.rpc("admin_archive_or_delete_product", { p_product: text(f, "id") });
  if (error) return { error: dbMessage(error) };
  await refresh();
  redirect("/admin/products");
}
export const archiveProduct = async (_: FormState, f: FormData) => run("Done", (db) => db.from("products").update(on(f, "restore") || text(f, "do") === "restore" ? { archived_at: null } : { archived_at: new Date().toISOString(), status: "draft" }).eq("id", text(f, "id")));

export const saveCategory = async (_: FormState, f: FormData) =>
  run("Category saved", (db) => {
    const row = { name: text(f, "name"), slug: slugify(text(f, "slug") || text(f, "name")), parent_id: orNull(f, "parent_id"), description: orNull(f, "description"), image_url: orNull(f, "image_url"), sort_order: whole(f, "sort_order", "Position") ?? 0, is_active: on(f, "is_active") };
    if (row.name.length < 2) throw new Bad("Give the category a name");
    return text(f, "id") ? db.from("categories").update(row).eq("id", text(f, "id")) : db.from("categories").insert(row);
  });
export const deleteCategory = async (_: FormState, f: FormData) => run("Category deleted", (db) => db.from("categories").delete().eq("id", text(f, "id")));

// ----------------------------------------------------------- inventory
export const receiveStock = async (_: FormState, f: FormData) =>
  run("Stock added", (db) => db.rpc("admin_receive_stock", { p_variant: text(f, "variant"), p_quantity: whole(f, "quantity", "Quantity"), p_unit_cost_paise: moneyOrNull(f, "cost", "Cost per unit"), p_supplier: text(f, "supplier"), p_note: text(f, "note"), p_opening: on(f, "opening") }));
export const adjustStock = async (_: FormState, f: FormData) => run("Stock adjusted", (db) => db.rpc("admin_adjust_stock", { p_variant: text(f, "variant"), p_action: text(f, "action"), p_quantity: whole(f, "quantity", "Quantity"), p_note: text(f, "note") }));

// ------------------------------------------------- coupons and messages
export const saveCoupon = async (_: FormState, f: FormData) =>
  run("Coupon saved", (db) => {
    const kind = text(f, "kind"), scope = text(f, "applies_to");
    const value = kind === "percent" ? whole(f, "value", "Percentage") : money(f, "value", "Discount");
    if (!value || value < 1 || (kind === "percent" && value > 100)) throw new Bad(kind === "percent" ? "Enter a percentage from 1 to 100" : "Enter the discount amount");
    const code = text(f, "code").toUpperCase();
    if (!/^[A-Z0-9]{3,24}$/.test(code)) throw new Bad("Codes use 3 to 24 letters and numbers, no spaces");
    const row = { code, kind, value, description: orNull(f, "description"), min_order_paise: moneyOrNull(f, "min_order", "Minimum cart value") ?? 0, max_discount_paise: moneyOrNull(f, "max_discount", "Maximum discount") || null, starts_at: when(f, "starts_at"), ends_at: when(f, "ends_at"),
      usage_limit: whole(f, "usage_limit", "Total uses") || null, per_customer_limit: whole(f, "per_customer_limit", "Uses per customer") || null, first_order_only: on(f, "first_order_only"), members_only: on(f, "members_only"), share_in_chat: on(f, "share_in_chat"), is_active: on(f, "is_active"), applies_to: scope, product_ids: scope === "products" ? f.getAll("product_ids") : [], category_ids: scope === "categories" ? f.getAll("category_ids") : [] };
    if (scope === "products" && !row.product_ids.length) throw new Bad("Tick at least one product");
    if (scope === "categories" && !row.category_ids.length) throw new Bad("Tick at least one category");
    if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) throw new Bad("The end date should be after the start date");
    return text(f, "id") ? db.from("coupons").update(row).eq("id", text(f, "id")) : db.from("coupons").insert(row);
  });
export const deleteCoupon = async (_: FormState, f: FormData) => run("Coupon deleted", (db) => db.from("coupons").delete().eq("id", text(f, "id")));

export const saveAnnouncement = async (_: FormState, f: FormData) =>
  run("Announcement saved", (db) => {
    const link = orNull(f, "link_url");
    if (link && !/^(\/|https:\/\/)/.test(link)) throw new Bad("Links start with / for a page here, or https:// for another site");
    const row = { label: orNull(f, "label"), message: text(f, "message"), code: orNull(f, "code")?.toUpperCase() ?? null, link_url: link, link_label: orNull(f, "link_label"), starts_at: when(f, "starts_at"), ends_at: when(f, "ends_at"), is_active: on(f, "is_active"), sort_order: whole(f, "sort_order", "Position") ?? 0 };
    if (row.message.length < 2) throw new Bad("Write the message");
    if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) throw new Bad("The end date should be after the start date");
    return text(f, "id") ? db.from("announcements").update(row).eq("id", text(f, "id")) : db.from("announcements").insert(row);
  });
export const deleteAnnouncement = async (_: FormState, f: FormData) => run("Announcement deleted", (db) => db.from("announcements").delete().eq("id", text(f, "id")));
export const saveBar = async (_: FormState, f: FormData) => run("Saved", (db) => {
  if (contrast(text(f, "background"), text(f, "color")) < 4.5) throw new Bad("The text would be hard to read on that background. Choose a darker background or lighter text");
  return db.from("store_settings").update({ announcement_enabled: on(f, "enabled"), announcement_background: text(f, "background"), announcement_color: text(f, "color"), marquee: lines(f, "marquee").slice(0, 12) }).eq("id", true); });

// ------------------------------------------------------------ expenses
export const saveExpense = async (_: FormState, f: FormData) =>
  run("Expense saved", (db) => {
    const row = { category_id: text(f, "category_id"), spent_on: text(f, "spent_on"), description: text(f, "description"), vendor: orNull(f, "vendor"), amount_paise: money(f, "amount", "Amount"), claimable_gst_paise: moneyOrNull(f, "claimable", "GST to claim") ?? 0, payment_method: orNull(f, "payment_method"), reference: orNull(f, "reference") };
    if (!row.amount_paise) throw new Bad("Enter the amount paid");
    if (!row.description) throw new Bad("Say what it was for");
    if (row.claimable_gst_paise >= row.amount_paise) throw new Bad("The GST to claim should be less than the amount paid");
    return text(f, "id") ? db.from("expenses").update(row).eq("id", text(f, "id")) : db.from("expenses").insert(row);
  });
export const voidExpense = async (_: FormState, f: FormData) => run("Expense removed", (db) => db.from("expenses").update({ voided_at: new Date().toISOString() }).eq("id", text(f, "id")));
export const addExpenseCategory = async (_: FormState, f: FormData) => run("Category added", (db) => { if (text(f, "name").length < 2) throw new Bad("Name the category"); return db.from("expense_categories").insert({ name: text(f, "name") }); });

export const makeMonthlyReport = async (_: FormState, f: FormData) => run("Report saved", (db) => db.rpc("generate_monthly_report", { p_month: text(f, "month") + "-01" }));

// ------------------------------------------------------------- content
export const saveRecipe = async (_: FormState, f: FormData) =>
  run("Recipe saved", (db) => {
    const row = { title: text(f, "title"), slug: slugify(text(f, "slug") || text(f, "title")), minutes: whole(f, "minutes", "Minutes"), kind: text(f, "kind"), summary: text(f, "summary"), image_url: orNull(f, "image_url"), ingredients: lines(f, "ingredients"), steps: lines(f, "steps"), is_published: on(f, "is_published"), sort_order: whole(f, "sort_order", "Position") ?? 0 };
    if (!row.title || !row.minutes || !row.kind || !row.summary) throw new Bad("Fill in the title, minutes, type and summary");
    return text(f, "id") ? db.from("recipes").update(row).eq("id", text(f, "id")) : db.from("recipes").insert(row);
  });
export const deleteRecipe = async (_: FormState, f: FormData) => run("Recipe deleted", (db) => db.from("recipes").delete().eq("id", text(f, "id")));
export const saveLabReport = async (_: FormState, f: FormData) =>
  run("Report saved", (db) => {
    const results = lines(f, "results").map((l) => { const i = l.indexOf(":"); if (i < 1) throw new Bad(`Write each result as “Test: result”. Check “${l}”`); return { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() }; });
    const row = { title: text(f, "title"), product_id: orNull(f, "product_id"), batch_number: orNull(f, "batch_number"), lab_name: orNull(f, "lab_name"), tested_on: orNull(f, "tested_on"), results, file_url: orNull(f, "file_url"), is_published: on(f, "is_published") };
    if (!row.title) throw new Bad("Give the report a title");
    if (row.is_published && !row.file_url) throw new Bad("Upload the lab's report before publishing, so customers can check it");
    return text(f, "id") ? db.from("lab_reports").update(row).eq("id", text(f, "id")) : db.from("lab_reports").insert(row);
  });
export const deleteLabReport = async (_: FormState, f: FormData) => run("Report deleted", (db) => db.from("lab_reports").delete().eq("id", text(f, "id")));
// -------------------------------------------------------------- Harvest Club
export const saveClubTerms = async (_: FormState, f: FormData) =>
  run("Saved. New members see this now; nothing changes for anyone who has already paid.", (db) => {
    const part = (k: string, name: string) => { const v = Number(text(f, k)); if (!text(f, k) || Number.isNaN(v) || v < 0 || v > 50) throw new Bad(`${name} should be from 0 to 50`); return v; };
    const gst = text(f, "gst_rate");
    if (gst && !(Number(gst) >= 0 && Number(gst) <= 100)) throw new Bad("The GST rate should be from 0 to 100");
    if (!/^(\d{4,8})?$/.test(text(f, "sac_code"))) throw new Bad("A SAC code has 4 to 8 digits");
    return db.from("club_settings").update({ is_open: on(f, "is_open"), price_paise: money(f, "price", "The price"), percent_off: part("percent_off", "Member discount"), birthday_percent: part("birthday_percent", "Birthday discount"), sac_code: orNull(f, "sac_code"), gst_rate: gst ? Number(gst) : null, updated_at: new Date().toISOString() }).eq("id", true);
  });
export const giveMembership = async (_: FormState, f: FormData) => run("Membership given, and recorded as complimentary", (db) => db.rpc("admin_give_membership", { p_email: text(f, "email"), p_months: whole(f, "months", "Months") ?? 0, p_reason: text(f, "reason") }));
export const cancelMembership = async (_: FormState, f: FormData) => run("Membership cancelled", (db) => db.rpc("admin_cancel_membership", { p_member: text(f, "id"), p_reason: text(f, "reason") }));
export const setClubProduct = async (_: FormState, f: FormData) => run("Saved", (db) => db.rpc("admin_set_club_product", { p_product: text(f, "id"), p_discount: on(f, "discount"), p_until: when(f, "until") }));
export const saveSelection = async (_: FormState, f: FormData) =>
  run("Selection saved", (db) => {
    const month = text(f, "month"), items = [...f.entries()].filter(([k, v]) => k.startsWith("q-") && Number(v) > 0).map(([k, v]) => ({ variant_id: k.slice(2), quantity: Math.min(6, Math.trunc(Number(v))) }));
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Bad("Choose the month");
    if (text(f, "title").length < 2) throw new Bad("Give the selection a name");
    if (on(f, "is_published") && !items.length) throw new Bad("Choose at least one jar before publishing");
    return db.from("honey_selections").upsert({ month: `${month}-01`, title: text(f, "title"), note: orNull(f, "note"), items, is_published: on(f, "is_published") });
  });
export const deleteSelection = async (_: FormState, f: FormData) => run("Selection deleted", (db) => db.from("honey_selections").delete().eq("month", text(f, "month")));

export const setReview = async (_: FormState, f: FormData) =>
  run("Done", async (db) => {
    const id = text(f, "id"), what = text(f, "do");
    if (what !== "delete") return db.from("reviews").update({ status: what }).eq("id", id);
    const { data } = await db.from("reviews").select("image_url").eq("id", id).maybeSingle(), path = bucketPath(data?.image_url, "review-images");
    const r = await db.from("reviews").delete().eq("id", id);
    if (!r.error && path) await db.storage.from("review-images").remove([path]);
    return r;
  });

/** Puts right a name or a slip in the words, or takes the photo off. Never the stars. */
export const editReview = async (_: FormState, f: FormData) =>
  run("Review saved", async (db) => {
    const id = text(f, "id"), name = text(f, "display_name"), body = text(f, "body"), place = text(f, "location"), drop = on(f, "drop_photo");
    if (name.length < 2 || name.length > 60) throw new Bad("The name should be 2 to 60 letters");
    if (body.length < 10 || body.length > 1500) throw new Bad("The review should be 10 to 1,500 letters");
    if (place.length === 1 || place.length > 60) throw new Bad("Check the city");
    const { data } = drop ? await db.from("reviews").select("image_url").eq("id", id).maybeSingle() : { data: null }, path = bucketPath(data?.image_url, "review-images");
    const r = await db.rpc("admin_edit_review", { p_id: id, p_name: name, p_location: place, p_body: body, p_drop_photo: drop });
    if (!r.error && path) await db.storage.from("review-images").remove([path]);
    return r;
  });

// --------------------------------------------------------- UGC videos
export const saveVideo = async (_: FormState, f: FormData) =>
  run("Video saved", async (db) => {
    const id = text(f, "id"), seconds = Number(text(f, "duration")), video = bucketPath(text(f, "video_url"), "ugc-videos"), poster = bucketPath(text(f, "poster_url"), "ugc-videos");
    if (!video) throw new Bad("Choose a video first");
    if (!(seconds > 0 && seconds <= 60)) throw new Bad("Videos can be up to 60 seconds");
    // The addresses are made here from the file names, so nothing outside our own storage can be shown.
    const url = (p: string) => db.storage.from("ugc-videos").getPublicUrl(p).data.publicUrl;
    const row = { title: text(f, "title"), caption: orNull(f, "caption"), video_url: url(video), poster_url: poster && url(poster), duration_seconds: seconds, is_active: on(f, "is_active") };
    if (row.title.length < 2) throw new Bad("Give the video a title");
    if (!id) {
      const { data: last } = await db.from("ugc_videos").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
      const r = await db.from("ugc_videos").insert({ ...row, sort_order: (last?.sort_order ?? 0) + 1 });
      if (r.error) await db.storage.from("ugc-videos").remove([video, poster].filter((x): x is string => !!x));
      return r;
    }
    const { data: old } = await db.from("ugc_videos").select("video_url, poster_url").eq("id", id).maybeSingle();
    const r = await db.from("ugc_videos").update(row).eq("id", id);
    const gone = [bucketPath(old?.video_url, "ugc-videos"), bucketPath(old?.poster_url, "ugc-videos")].filter((p): p is string => !!p && p !== video && p !== poster);
    if (!r.error && gone.length) await db.storage.from("ugc-videos").remove(gone);
    return r;
  });
export const moveVideo = async (_: FormState, f: FormData) =>
  run("Done", async (db) => {
    const id = text(f, "id"), what = text(f, "do");
    if (what === "show" || what === "hide") return db.from("ugc_videos").update({ is_active: what === "show" }).eq("id", id);
    const { data } = await db.from("ugc_videos").select("id").order("sort_order").order("created_at"), ids = (data ?? []).map((v) => v.id as string), i = ids.indexOf(id), j = what === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const done = await Promise.all(ids.map((x, n) => db.from("ugc_videos").update({ sort_order: n + 1 }).eq("id", x)));
    return done.find((d) => d.error) ?? undefined;
  });
export const deleteVideo = async (_: FormState, f: FormData) =>
  run("Video deleted", async (db) => {
    const { data: old } = await db.from("ugc_videos").select("video_url, poster_url").eq("id", text(f, "id")).maybeSingle();
    const r = await db.from("ugc_videos").delete().eq("id", text(f, "id"));
    const files = [bucketPath(old?.video_url, "ugc-videos"), bucketPath(old?.poster_url, "ugc-videos")].filter((p): p is string => !!p);
    if (!r.error && files.length) await db.storage.from("ugc-videos").remove(files);
    return r;
  });

// ------------------------------------------------------ welcome offer
export const saveWelcome = async (_: FormState, f: FormData) =>
  run("Saved", async (db) => {
    if (text(f, "do") === "create") {
      const percent = whole(f, "percent", "Percent off") ?? 0;
      if (percent < 1 || percent > 90) throw new Bad("Enter a percentage from 1 to 90");
      const code = `WELCOME${percent}`, r = await db.from("coupons").insert({ code, kind: "percent", value: percent, first_order_only: true, per_customer_limit: 1, applies_to: "all", is_active: true, description: "Welcome popup" });
      if (r.error) return r.error.code === "23505" ? Promise.reject(new Bad(`${code} already exists. Choose it below.`)) : r;
      return db.from("store_settings").update({ welcome_enabled: true, welcome_code: code }).eq("id", true);
    }
    const code = orNull(f, "welcome_code"), show = on(f, "welcome_enabled");
    if (show && !code) throw new Bad("Choose the coupon it should offer");
    const r = await db.from("store_settings").update({ welcome_enabled: show, welcome_code: code }).eq("id", true);
    if (!r.error && show && !(await db.rpc("welcome_offer")).data) throw new Bad("Saved, but the popup stays hidden: that coupon isn't working right now. Check that it's active and in date.");
    return r;
  });
export const setEnquiry = async (_: FormState, f: FormData) => run("Done", (db) => (text(f, "do") === "delete" ? db.from("contact_enquiries").delete().eq("id", text(f, "id")) : db.from("contact_enquiries").update({ status: text(f, "do") }).eq("id", text(f, "id"))));

// ------------------------------------------------------------ settings
export const saveStore = async (_: FormState, f: FormData) =>
  run("Store settings saved", (db) => {
    const insta = orNull(f, "instagram_url");
    if (insta && !insta.startsWith("https://")) throw new Bad("The Instagram link should start with https://");
    return db.from("store_settings").update({ support_email: orNull(f, "support_email"), support_phone: orNull(f, "support_phone"), instagram_url: insta, shipping_fee_paise: moneyOrNull(f, "shipping_fee", "Delivery fee") ?? 0, free_shipping_over_paise: moneyOrNull(f, "free_over", "Free delivery amount") || null, cod_enabled: on(f, "cod_enabled"), seeds_shared: whole(f, "seeds_shared", "Seeds shared"), dispatch_note: orNull(f, "dispatch_note"), returns_note: orNull(f, "returns_note") }).eq("id", true);
  });
export const saveBusiness = async (_: FormState, f: FormData) =>
  run("Business details saved", (db) => {
    const code = orNull(f, "state_code");
    return db.from("business_settings").update({ legal_name: text(f, "legal_name") || "MIDNATURE", address_line1: orNull(f, "address_line1"), address_line2: orNull(f, "address_line2"), city: orNull(f, "city"), state_code: code, state: code && stateName(code), pincode: orNull(f, "pincode"), email: orNull(f, "email"), phone: orNull(f, "phone"), fssai_number: orNull(f, "fssai_number"), invoice_prefix: text(f, "invoice_prefix").toUpperCase(), invoice_footer: orNull(f, "invoice_footer") }).eq("id", true);
  });
export const saveGst = async (_: FormState, f: FormData) =>
  run("GST settings saved. Existing orders and invoices are unchanged.", (db) => {
    const rate = text(f, "default_gst_rate");
    if (rate && !/^\d{1,2}(\.\d{1,2})?$/.test(rate)) throw new Bad("The rate should be a number like 5 or 12");
    return db.from("business_settings").update({ gst_enabled: on(f, "gst_enabled"), gstin: orNull(f, "gstin")?.toUpperCase() ?? null, prices_include_gst: text(f, "pricing") !== "exclusive", default_gst_rate: rate ? Number(rate) : null }).eq("id", true);
  });

// ------------------------------------------------------- chat and support
export async function replyToChat(_: FormState, f: FormData): Promise<FormState> {
  const { supabase: db } = await requireAdmin();
  const id = text(f, "id"), body = text(f, "body");
  const { data: s } = await db.from("chat_sessions").select("customer_seen_at, email").eq("id", id).single();
  const { error } = await db.rpc("admin_chat_reply", { p_session: id, p_body: body });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/admin/support", "layout");
  // Email the reply too if they've closed the chat.
  if (s?.email && Date.now() - Date.parse(s.customer_seen_at) > 60e3) {
    const { data: store } = await db.from("store_settings").select("support_email").single();
    after(() => sendEmail({ kind: "support-reply", to: s.email!, replyTo: store?.support_email, subject: "A reply from MIDNATURE", text: `${body}\n\nReply to this email, or open the chat on our website in the same browser.\n\nMIDNATURE` }));
    return { ok: "Sent. They've left the chat, so it's going by email too.", at: Date.now() };
  }
  return { ok: "Sent", at: Date.now() };
}
export const setChat = async (_: FormState, f: FormData) =>
  run("Updated", async (db) => {
    const id = text(f, "id"), what = text(f, "do");
    const status = { take: "human", bot: "bot", resolve: "resolved", waiting: "waiting" }[what];
    if (!status) throw new Bad("Unknown action");
    const { user } = await requireAdmin();
    const r = await db.from("chat_sessions").update({ status, ...(what === "take" && { assigned_to: user.id }) }).eq("id", id);
    if (r.error) return r;
    if (what === "take") return db.from("support_tickets").update({ status: "in_progress", assigned_to: user.id }).eq("session_id", id).eq("status", "open");
    if (what === "resolve") return db.from("support_tickets").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("session_id", id).neq("status", "resolved");
    return r;
  });
export const saveTicket = async (_: FormState, f: FormData) => run("Ticket saved", (db) => db.from("support_tickets").update({ status: text(f, "status"), assigned_to: orNull(f, "assigned_to"), note: orNull(f, "note"), resolved_at: text(f, "status") === "resolved" ? new Date().toISOString() : null }).eq("id", text(f, "id")));
export const saveFaq = async (_: FormState, f: FormData) =>
  run("Answer saved", (db) => {
    const row = { question: text(f, "question"), answer: text(f, "answer"), keywords: text(f, "keywords"), is_active: on(f, "is_active"), sort_order: whole(f, "sort_order", "Position") ?? 0 };
    if (row.question.length < 3 || row.answer.length < 2) throw new Bad("Write the question and the answer");
    return text(f, "id") ? db.from("chat_faqs").update(row).eq("id", text(f, "id")) : db.from("chat_faqs").insert(row);
  });
export const deleteFaq = async (_: FormState, f: FormData) => run("Answer deleted", (db) => db.from("chat_faqs").delete().eq("id", text(f, "id")));
export const saveAssistant = async (_: FormState, f: FormData) =>
  run("Assistant settings saved", (db) => {
    const hours: Record<string, [string, string]> = {};
    for (const d of ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]) {
      const a = text(f, `${d}_from`), b = text(f, `${d}_to`);
      if (!a && !b) continue;
      if (!a || !b || a >= b) throw new Bad("Each open day needs a start time and a later end time");
      hours[d] = [a, b];
    }
    if (text(f, "welcome").length < 5) throw new Bad("Write a welcome message");
    return db.from("chat_settings").update({ chat_enabled: on(f, "chat_enabled"), assistant_enabled: on(f, "assistant_enabled"), guide_enabled: on(f, "guide_enabled"), nudge_enabled: on(f, "nudge_enabled"), human_enabled: on(f, "human_enabled"), welcome: text(f, "welcome"), business_info: text(f, "business_info"), reply_note: orNull(f, "reply_note"), hours }).eq("id", true);
  });
