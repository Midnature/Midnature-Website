import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { sendStatusEmail, statusEmails } from "@/lib/order-email";
import { istTime, saveNews } from "@/lib/shiprocket";

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** Shiprocket calls this when a parcel moves. It doesn't sign its messages, so the secret we gave it must match.
    Its rules forbid the word "shiprocket" in this address. It never retries: the nightly job asks about anything missed. */
export async function POST(request: Request) {
  const want = process.env.SHIPROCKET_WEBHOOK_TOKEN, given = request.headers.get("x-api-key") ?? request.headers.get("authorization") ?? "";
  if (!want || want.length < 16 || !same(given, want)) return new Response("Not allowed", { status: 401 });
  const j = await request.json().catch(() => null);
  const awb = String(j?.awb ?? "").trim(), status = Number(j?.shipment_status_id);
  if (!awb || awb.length > 60 || !Number.isInteger(status) || Number(j?.is_return) === 1) return new Response("ok"); // a test call, or not ours
  after(async () => {
    try {
      const r = await saveNews({ awb, id: status, status: String(j.shipment_status || j.current_status || ""), at: istTime(j.current_timestamp) ?? new Date(), expected: typeof j.etd === "string" ? j.etd : null });
      if (r.order && r.status && statusEmails(r.status)) await sendStatusEmail(r.order, r.status);
    } catch (e) { console.error("Courier update not saved", e); }
  });
  return new Response("ok");
}
