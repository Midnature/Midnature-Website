import { z } from "zod";
import { startLookup } from "@/lib/support/orders";
import { findSession, say, startSession } from "@/lib/support/session";

/** The secure form. Order details never come from the order number alone. */
export async function POST(request: Request) {
  const d = z.object({ number: z.string().trim().min(3).max(30), phone: z.string().trim().min(10).max(20) }).safeParse(await request.json().catch(() => null));
  if (!d.success) return Response.json({ error: "Enter the order number and the 10-digit phone number" }, { status: 400 });
  const s = (await findSession()) ?? (await startSession("/track"));
  await say(s.id, "customer", `Track order ${d.data.number}`, [], { topic: "Order tracking" });
  const r = await startLookup(s, d.data.number, d.data.phone);
  await say(s.id, "assistant", r.text, r.cards);
  return Response.json({ ok: true });
}
