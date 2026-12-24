import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";
import { asDoc, type OfflineBill } from "@/lib/offline";
import type { FileSpec } from "@/lib/pdf/make";

/** Offline bills to print or download. */
export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = new URL(request.url).searchParams, ids = z.array(z.uuid()).min(1).max(100).safeParse((q.get("ids") ?? "").split(","));
  if (!ids.success) return new Response("Choose up to 100 bills", { status: 400 });
  const bills = must(await db.from("offline_bills").select("*").in("id", ids.data).order("issued_at")) as OfflineBill[];
  if (!bills.length) return new Response("That bill wasn't found", { status: 404 });
  return Response.json({ make: "documents", docs: bills.map(asDoc), thermal: q.get("size") === "thermal", name: bills.length === 1 ? bills[0].number : "MIDNATURE-offline-bills" } satisfies FileSpec, { headers: { "cache-control": "private, no-store" } });
}
