import { withinLimit } from "@/lib/server-utils";
import { checkCode } from "@/lib/support/orders";
import { findSession, say } from "@/lib/support/session";

export async function POST(request: Request) {
  const { code } = await request.json().catch(() => ({}));
  const s = await findSession();
  if (!s) return Response.json({ error: "Start again with your order number" }, { status: 400 });
  if (!(await withinLimit("chat-verify", 20, 3600))) return Response.json({ error: "Too many tries. Wait an hour, or ask for a person." }, { status: 429 });
  const order = await checkCode(s, String(code ?? "").trim());
  if (!order) return Response.json({ error: "That code isn't right or has expired. Codes last 10 minutes and allow 5 tries." }, { status: 400 });
  await say(s.id, "assistant", "Verified, thank you. Here's the latest on your order.", [{ type: "order", order }]);
  return Response.json({ ok: true });
}
