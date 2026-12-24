import { z } from "zod";
import { itemsSchema } from "@/lib/checkout";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";
import { answer, simple, topic } from "@/lib/support/brain";
import { chatState, findSession, say, startSession } from "@/lib/support/session";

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
    const { data: settings } = await db.from("chat_settings").select("chat_enabled, assistant_enabled, human_enabled").single();
    if (!settings?.chat_enabled) return down();
    const s = (await findSession()) ?? (await startSession(page));
    await say(s.id, "customer", message, [], { topic: topic(message) });

    // With a person, or waiting for one, the assistant stays out of it.
    if (s.status === "human" || s.status === "waiting") return Response.json({ ok: true });
    if (s.status === "resolved") await db.from("chat_sessions").update({ status: "bot" }).eq("id", s.id);

    let r;
    if (!settings.assistant_enabled) r = simple(settings.human_enabled);
    else {
      try {
        const { memory, ...reply } = await answer(s, message, { items: cart.items, coupon: cart.coupon ?? null });
        r = reply;
        await db.from("chat_sessions").update({ context: memory }).eq("id", s.id);
      } catch (e) {
        console.error("Assistant failed", e);
        r = { ...simple(settings.human_enabled), meta: { simple: true, failed: true } };
      }
    }
    await say(s.id, "assistant", r.text, r.cards, r.meta);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Chat failed", e);
    return down();
  }
}
