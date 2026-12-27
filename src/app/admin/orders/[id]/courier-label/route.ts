import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { ShiprocketError, labelUrl, shiprocketReady } from "@/lib/shiprocket";

/** The courier's own label, fetched fresh each time. Admins only; the file passes straight through. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params, say = (error: string, status: number) => Response.json({ error }, { status });
  if (!z.uuid().safeParse(id).success) return say("Not found", 404);
  const { data: s } = await supabase.from("shipments").select("sr_shipment_id, reference, state").eq("order_id", id).eq("state", "booked").maybeSingle();
  if (!s) return say("Book the courier first", 409);
  if (!shiprocketReady()) return say("Shiprocket isn't connected", 503);
  try {
    const file = await fetch(await labelUrl(s.sr_shipment_id), { signal: AbortSignal.timeout(20000) });
    if (!file.ok || !file.body) return say("The label couldn't be downloaded. Try again.", 502);
    return new Response(file.body, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="label-${s.reference}.pdf"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  } catch (e) {
    if (e instanceof ShiprocketError) return say(e.message, 502);
    console.error("Label failed", e);
    return say("The label couldn't be downloaded. Try again.", 502);
  }
}
