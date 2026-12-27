import { timingSafeEqual } from "node:crypto";
import { canStart, startBackup } from "@/lib/backups";
import { sendOwedEmails, sendStatusEmail, statusEmails } from "@/lib/order-email";
import { askWhere, shiprocketReady } from "@/lib/shiprocket";
import { emailReady, sendEmails } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { tellWaiting } from "@/lib/notify";
import { serviceClient } from "@/lib/supabase/service";

/** Run by worker/index.ts at 1 am India time, never over the internet: frees unpaid orders, reminds members whose honey box is due, and saves last month's report if it isn't there yet. */
export async function GET(request: Request) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return new Response("Not allowed", { status: 401 });
  const db = serviceClient();
  const expired = await db.rpc("expire_unpaid_orders");
  const now = new Date(Date.now() + 5.5 * 3600e3);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const existing = await db.from("monthly_reports").select("month").eq("month", month).maybeSingle();
  const made = existing.data ? null : await db.rpc("generate_monthly_report", { p_month: month });
  const told = await tellWaiting().catch((e) => { console.error("Alerts not sent", e); return null; });
  // One email when a member's honey box comes due. It never orders or charges anything.
  let boxes = 0;
  if (emailReady()) {
    const { data: due, error: e } = await db.rpc("honey_boxes_due", { p_limit: 40 });
    if (e) console.error("Honey boxes not read", e.message);
    const list = (due ?? []) as { id: string; email: string; full_name: string }[];
    boxes = (await sendEmails(list.map((b) => ({ kind: "honey-box", to: b.email, subject: "Your honey box is ready to order", text: `Hello ${b.full_name},\n\nIt's time for your next MIDNATURE honey box. Nothing has been ordered or charged: open your box, change it if you like, and buy it when it suits you.\n${siteUrl()}/account/club\n\nTo stop these reminders, pause or cancel the box on the same page.\n\nMIDNATURE` }))).catch((x) => { console.error("Box reminders not sent", x); return []; })).filter(Boolean).length;
  }
  const again = await sendOwedEmails(3); // order emails that failed or never started
  // Shiprocket never repeats an update we missed, so ask about the parcels we've heard least from. Few at a time: the free plan allows 50 calls a run.
  let parcels = 0;
  if (shiprocketReady()) {
    const { data: moving } = await db.from("shipments").select("awb").eq("state", "booked").not("awb", "is", null).or("status_id.is.null,status_id.not.in.(7,10,12,14,23,24,25,26,44)").order("updated_at").limit(again ? 4 : 8);
    for (const s of moving ?? []) {
      try { const r = await askWhere(s.awb!); parcels++; if (r.news && r.order && r.status && statusEmails(r.status)) await sendStatusEmail(r.order, r.status); }
      catch (e) { console.error("Parcel not checked", s.awb, e); break; }
    }
  }
  // Last, so the backup includes tonight's changes. A spare clock at GitHub covers for this one.
  const backup = canStart() ? await startBackup("daily", "schedule") : "not connected";
  if (backup) console.error("Daily backup not started:", backup);
  const error = expired.error ?? existing.error ?? made?.error;
  if (error) {
    console.error("Nightly job failed", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ expired: expired.data, boxes, report: made ? month : "already saved", alerts: told?.sent ?? 0, emails_again: again, parcels, backup: backup ?? "started" });
}
