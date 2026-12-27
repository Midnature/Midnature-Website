import { timingSafeEqual } from "node:crypto";
import { canStart, startBackup } from "@/lib/backups";
import { sendStatusEmail, statusEmails } from "@/lib/order-email";
import { askWhere, shiprocketReady } from "@/lib/shiprocket";
import { tellWaiting } from "@/lib/notify";
import { serviceClient } from "@/lib/supabase/service";

/** Run by worker/index.ts at 1 am India time, never over the internet: frees unpaid orders, places club deliveries that are due, and saves last month's report if it isn't there yet. */
export async function GET(request: Request) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return new Response("Not allowed", { status: 401 });
  const db = serviceClient();
  const expired = await db.rpc("expire_unpaid_orders");
  const club = await db.rpc("run_club_orders");
  const now = new Date(Date.now() + 5.5 * 3600e3);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const existing = await db.from("monthly_reports").select("month").eq("month", month).maybeSingle();
  const made = existing.data ? null : await db.rpc("generate_monthly_report", { p_month: month });
  const told = await tellWaiting().catch((e) => { console.error("Alerts not sent", e); return null; });
  // Shiprocket never repeats an update we missed, so ask about the parcels we've heard least from. Few at a time: the free plan allows 50 calls a run.
  let parcels = 0;
  if (shiprocketReady()) {
    const { data: moving } = await db.from("shipments").select("awb").eq("state", "booked").not("awb", "is", null).or("status_id.is.null,status_id.not.in.(7,10,12,14,23,24,25,26,44)").order("updated_at").limit(8);
    for (const s of moving ?? []) {
      try { const r = await askWhere(s.awb!); parcels++; if (r.news && r.order && r.status && statusEmails(r.status)) await sendStatusEmail(r.order, r.status); }
      catch (e) { console.error("Parcel not checked", s.awb, e); break; }
    }
  }
  // Last, so the backup includes tonight's changes. A spare clock at GitHub covers for this one.
  const backup = canStart() ? await startBackup("daily", "schedule") : "not connected";
  if (backup) console.error("Daily backup not started:", backup);
  const error = expired.error ?? club.error ?? existing.error ?? made?.error;
  if (error) {
    console.error("Nightly job failed", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ expired: expired.data, club_orders: club.data, report: made ? month : "already saved", alerts: told?.sent ?? 0, parcels, backup: backup ?? "started" });
}
