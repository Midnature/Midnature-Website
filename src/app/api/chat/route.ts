import { z } from "zod";
import { itemsSchema } from "@/lib/checkout";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";
import { aiReady, answer, fallback, topic } from "@/lib/support/brain";
import { chatState, findSession, say, startSession } from "@/lib/support/session";
import type { ChatMessage } from "@/lib/support/types";

export const maxDuration = 60;
const down = () => Response.json({ error: "Chat isn't available right now. Please use the contact page." }, { status: 503 });

export async function GET(request: Request) {
  try {
    const after = Number(new URL(request.url).searchParams.get("after")) || 0;
    return Response.json(await chatState(await findSession(), after), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("Chat failed to load", e);
    return down();
  }
}

const body = z.object({ message: z.string().trim().min(1, "Write a message first").max(1000, "Please keep messages under 1,000 characters"), page: z.string().max(300).default("/"), cart: z.object({ items: itemsSchema, coupon: z.string().max(40).nullish() }).default({ items: [] }) });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { message, page, cart } = parsed.data;
  try {
    if (!(await withinLimit("chat", 40, 600))) return Response.json({ error: "You're sending messages very quickly. Take a short break and try again." }, { status: 429 });
    const db = serviceClient();
    const { data: settings } = await db.from("ai_settings").select("chat_enabled, ai_enabled, daily_limit").single();
    if (!settings?.chat_enabled) return down();
    const s = (await findSession()) ?? (await startSession(page));
    await say(s.id, "customer", message, [], { topic: topic(message) });

    // With a person, or waiting for one, the AI stays out of it.
    if (s.status === "human" || s.status === "waiting") return Response.json({ ok: true });
    if (s.status === "resolved") await db.from("chat_sessions").update({ status: "ai" }).eq("id", s.id);

    const midnight = new Date(new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) + "T00:00:00+05:30").toISOString();
    const [{ data: history }, { count: today }, { count: here }] = await Promise.all([
      db.from("chat_messages").select("id, role, body, cards, helpful, created_at").eq("session_id", s.id).neq("role", "system").order("id", { ascending: false }).limit(24),
      db.from("chat_messages").select("id", { count: "exact", head: true }).eq("role", "assistant").gte("created_at", midnight).not("meta->ms", "is", null),
      db.from("chat_messages").select("id", { count: "exact", head: true }).eq("session_id", s.id).eq("role", "assistant").gte("created_at", midnight),
    ]);
    let r;
    if (!settings.ai_enabled || !aiReady()) r = await fallback(message, "off");
    else if ((today ?? 0) >= settings.daily_limit || (here ?? 0) >= 80) r = await fallback(message, "limit");
    else {
      try {
        r = await answer(s, (history ?? []).reverse() as ChatMessage[], { items: cart.items, coupon: cart.coupon ?? null }, page);
      } catch (e) {
        console.error("Assistant failed", e);
        r = await fallback(message, "error");
      }
    }
    await say(s.id, "assistant", r.text, r.cards, r.meta);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Chat failed", e);
    return down();
  }
}
