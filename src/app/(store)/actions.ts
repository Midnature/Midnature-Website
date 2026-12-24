"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { addressSchema, firstIssue } from "@/lib/checkout";
import { dbMessage, withinLimit, type FormState } from "@/lib/server-utils";
import { userClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

const optional = (max: number) => z.string().trim().max(max).transform((v) => v || null);

export async function sendEnquiry(_: FormState, f: FormData): Promise<FormState> {
  if (f.get("website")) return { ok: "Thanks, we've got your message." }; // only bots fill this hidden box
  const d = z.object({ name: z.string().trim().min(2, "Enter your name").max(120), email: z.email("Enter a valid email address").max(200), phone: optional(20), subject: optional(160), message: z.string().trim().min(10, "Tell us a little more").max(4000) }).safeParse(Object.fromEntries(f));
  if (!d.success) return { error: firstIssue(d.error) };
  if (!(await withinLimit("enquiry", 5, 3600))) return { error: "You've sent several messages already. Try again in an hour." };
  const { error } = await serviceClient().from("contact_enquiries").insert(d.data);
  return error ? { error: dbMessage(error) } : { ok: "Thanks, we've got your message." };
}

export type TrackResult = FormState & { order?: { order_number: string; status: string; courier: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery_on: string | null; events: { id: number; status: string; note: string | null; created_at: string }[] } };
export async function trackOrder(_: TrackResult | null, f: FormData): Promise<TrackResult> {
  if (!(await withinLimit("track", 15, 600))) return { error: "Too many tries. Wait a few minutes and try again." };
  const number = String(f.get("number") ?? "").trim().toUpperCase();
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const { data } = await serviceClient().from("orders").select("order_number, status, courier, tracking_number, tracking_url, estimated_delivery_on, order_events(id, status, note, created_at)").eq("order_number", number).eq("email", email).maybeSingle();
  if (!data) return { error: "No order matches that number and email. Check both and try again." };
  const { order_events, ...order } = data;
  return { order: { ...order, events: order_events.sort((a, b) => a.id - b.id) } };
}

async function me() {
  const user = await getUser();
  if (!user) throw new Error("Not signed in");
  return { user, db: await userClient() };
}

export async function saveProfile(_: FormState, f: FormData): Promise<FormState> {
  const { user, db } = await me();
  const d = z.object({ full_name: z.string().trim().min(2, "Enter your name").max(120), phone: optional(20) }).safeParse(Object.fromEntries(f));
  if (!d.success) return { error: firstIssue(d.error) };
  const { error } = await db.from("profiles").update(d.data).eq("id", user.id);
  revalidatePath("/account");
  return error ? { error: dbMessage(error) } : { ok: "Saved" };
}

export async function saveAddress(_: FormState, f: FormData): Promise<FormState> {
  const { user, db } = await me();
  const d = addressSchema.safeParse(Object.fromEntries(f));
  if (!d.success) return { error: firstIssue(d.error) };
  const { count } = await db.from("addresses").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= 20) return { error: "You can save up to 20 addresses. Delete one first." };
  const { error } = await db.from("addresses").insert({ ...d.data, user_id: user.id, is_default: !count });
  revalidatePath("/account");
  return error ? { error: dbMessage(error) } : { ok: "Address saved" };
}

export async function addressAction(_: FormState, f: FormData): Promise<FormState> {
  const { user, db } = await me();
  const id = String(f.get("id"));
  if (f.get("do") === "delete") await db.from("addresses").delete().eq("id", id).eq("user_id", user.id);
  else {
    await db.from("addresses").update({ is_default: false }).eq("user_id", user.id);
    await db.from("addresses").update({ is_default: true }).eq("id", id).eq("user_id", user.id);
  }
  revalidatePath("/account");
  return null;
}

export async function sendReview(_: FormState, f: FormData): Promise<FormState> {
  const { user, db } = await me();
  const d = z.object({ product_id: z.uuid(), display_name: z.string().trim().min(2, "Enter the name to show").max(60), rating: z.coerce.number().int().min(1, "Choose a rating").max(5), body: z.string().trim().min(10, "Write at least a sentence").max(1500) }).safeParse(Object.fromEntries(f));
  if (!d.success) return { error: firstIssue(d.error) };
  const { error } = await db.from("reviews").insert({ ...d.data, user_id: user.id });
  if (error?.code === "23505") return { error: "You've already reviewed this product." };
  return error ? { error: dbMessage(error) } : { ok: "Thank you. Your review will appear once we've checked it." };
}

export async function joinNewsletter(_: FormState, f: FormData): Promise<FormState> {
  const e = z.email("Enter a valid email address").max(200).safeParse(String(f.get("email") ?? "").trim().toLowerCase());
  if (!e.success) return { error: firstIssue(e.error) };
  if (!(await withinLimit("newsletter", 8, 3600))) return { error: "Too many tries. Try again in an hour." };
  const { error } = await serviceClient().from("newsletter_subscribers").upsert({ email: e.data }, { ignoreDuplicates: true });
  return error ? { error: dbMessage(error) } : { ok: "You're on the list." };
}

export async function notifyMe(_: FormState, f: FormData): Promise<FormState> {
  const d = z.object({ product_id: z.uuid(), email: z.email("Enter a valid email address").max(200) }).safeParse({ product_id: f.get("product_id"), email: String(f.get("email") ?? "").trim().toLowerCase() });
  if (!d.success) return { error: firstIssue(d.error) };
  if (!(await withinLimit("notify", 12, 3600))) return { error: "Too many tries. Try again in an hour." };
  const { error } = await serviceClient().from("product_alerts").upsert(d.data, { ignoreDuplicates: true });
  return error ? { error: dbMessage(error) } : { ok: "Noted. We'll email you." };
}

export async function joinClub(_: FormState, f: FormData): Promise<FormState> {
  const { user } = await me();
  const plan = z.uuid().safeParse(f.get("plan"));
  const a = addressSchema.safeParse(Object.fromEntries(f));
  if (!plan.success) return { error: "Choose a plan" };
  if (!a.success) return { error: firstIssue(a.error) };
  if (!(await withinLimit("club", 6, 3600))) return { error: "Too many tries. Try again in an hour." };
  const { data, error } = await serviceClient().rpc("join_club", { p_user: user.id, p_plan: plan.data, p_email: user.email, p_phone: a.data.phone, p_address: a.data });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/", "layout");
  redirect(`/order/${data.id}`);
}

export async function clubAction(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await me();
  const { error } = await db.rpc("set_club_membership", { p_member: String(f.get("id")), p_action: String(f.get("do")) });
  revalidatePath("/account");
  return error ? { error: dbMessage(error) } : null;
}
