import { serviceClient } from "@/lib/supabase/service";
import { findSession } from "@/lib/support/session";

export async function POST(request: Request) {
  const { id, helpful } = await request.json().catch(() => ({}));
  const s = await findSession();
  if (s && Number.isInteger(id) && typeof helpful === "boolean") await serviceClient().from("chat_messages").update({ helpful }).eq("id", id).eq("session_id", s.id).eq("role", "assistant");
  return Response.json({ ok: true });
}
