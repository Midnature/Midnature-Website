import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getUser } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/service";
import type { Memory } from "./brain";
import type { Card, ChatMessage, ChatState } from "./types";

const COOKIE = "mn_chat";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export type Session = { id: string; user_id: string | null; name: string | null; email: string | null; phone: string | null; status: ChatState["status"]; context: Memory | null };

/** The chat belonging to this browser. The cookie can't be read by scripts, and only its hash is stored. */
export async function findSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const { data } = await serviceClient().from("chat_sessions").select("id, user_id, name, email, phone, status, context").eq("token_hash", hash(token)).gte("last_message_at", new Date(Date.now() - 7 * 864e5).toISOString()).maybeSingle();
  if (!data) return null;
  const user = await getUser();
  // A chat started by one account is never shown to another on a shared computer.
  if (data.user_id && data.user_id !== user?.id) return null;
  if (user && !data.user_id) {
    await serviceClient().from("chat_sessions").update({ user_id: user.id, email: data.email ?? user.email }).eq("id", data.id);
    return { ...data, user_id: user.id, email: data.email ?? user.email ?? null } as Session;
  }
  return data as Session;
}

export async function startSession(page: string): Promise<Session> {
  const token = randomBytes(32).toString("base64url");
  const user = await getUser();
  const db = serviceClient();
  const profile = user ? (await db.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle()).data : null;
  const { data, error } = await db.from("chat_sessions").insert({ token_hash: hash(token), user_id: user?.id ?? null, email: user?.email ?? null, name: profile?.full_name ?? null, phone: profile?.phone ?? null, started_on: page.slice(0, 200) }).select("id, user_id, name, email, phone, status, context").single();
  if (error) throw new Error(error.message);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.SITE_URL?.startsWith("http://"), path: "/", maxAge: 7 * 86400 });
  return data as Session;
}

export async function say(session: string, role: ChatMessage["role"], body: string, cards: Card[] = [], meta: object = {}): Promise<ChatMessage> {
  const db = serviceClient();
  const { data, error } = await db.from("chat_messages").insert({ session_id: session, role, body, cards, meta }).select("id, role, body, cards, helpful, created_at").single();
  if (error) throw new Error(error.message);
  await db.from("chat_sessions").update({ last_message_at: data.created_at, ...(role === "customer" && { customer_seen_at: data.created_at }) }).eq("id", session);
  return data as ChatMessage;
}

export async function chatState(s: Session | null, after = 0): Promise<ChatState> {
  const db = serviceClient();
  const [user, settings] = await Promise.all([getUser(), db.from("chat_settings").select("human_enabled").single()]);
  const base = { signedIn: !!user, human: settings.data?.human_enabled ?? false };
  if (!s) return { ...base, status: "bot", messages: [], contact: { name: null, email: user?.email ?? null, phone: null }, ticket: null };
  const [m, t] = await Promise.all([
    db.from("chat_messages").select("id, role, body, cards, helpful, created_at").eq("session_id", s.id).gt("id", after).order("id", { ascending: false }).limit(120),
    db.from("support_tickets").select("number, status").eq("session_id", s.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("chat_sessions").update({ customer_seen_at: new Date().toISOString() }).eq("id", s.id),
  ]);
  return { ...base, status: s.status, messages: (m.data ?? []).reverse() as ChatMessage[], contact: { name: s.name, email: s.email, phone: s.phone }, ticket: t.data };
}
