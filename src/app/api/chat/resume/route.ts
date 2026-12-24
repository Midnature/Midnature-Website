import { serviceClient } from "@/lib/supabase/service";
import { findSession, say } from "@/lib/support/session";

/** Goes back to the assistant while the request to the team stays open. */
export async function POST() {
  const s = await findSession();
  if (s?.status !== "waiting") return Response.json({ ok: true });
  await serviceClient().from("chat_sessions").update({ status: "ai" }).eq("id", s.id);
  await say(s.id, "system", "You're back with the AI assistant. Our team still has your request and will reply.");
  return Response.json({ ok: true });
}
