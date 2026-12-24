import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { pdfResponse } from "@/lib/pdf/base";
import { DocumentsPdf } from "@/lib/pdf/documents";
import { labelsPdf, packingPdf, type PackOrder } from "@/lib/pdf/fulfilment";
import { must } from "@/lib/must";
import type { Doc } from "@/lib/types";

export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = new URL(request.url).searchParams;
  const ids = z.array(z.uuid()).min(1).max(100).safeParse((q.get("ids") ?? "").split(","));
  if (!ids.success) return new Response("Choose up to 100 orders", { status: 400 });
  const type = q.get("type"), download = q.has("download");
  if (type === "invoice") {
    const docs = must(await db.from("documents").select("*").in("order_id", ids.data).eq("kind", "invoice").order("issued_at")) as Doc[];
    if (!docs.length) return new Response("These orders don't have invoices yet", { status: 404 });
    return pdfResponse(<DocumentsPdf docs={docs} thermal={q.get("size") === "thermal"} />, docs.length === 1 ? docs[0].number : "MIDNATURE-invoices", download);
  }
  const [orders, sender] = await Promise.all([
    db.from("orders").select("*, order_items(product_name, variant_label, sku, quantity, refunded_quantity)").in("id", ids.data).order("created_at").then(must),
    db.from("business_settings").select("legal_name, address_line1, address_line2, city, state, pincode, phone").single().then(must),
  ]);
  if (!orders.length) return new Response("Order not found", { status: 404 });
  if (type === "label") return pdfResponse(await labelsPdf(orders as PackOrder[], sender), "MIDNATURE-labels", download);
  return pdfResponse(packingPdf(orders as PackOrder[], sender), "MIDNATURE-packing-slips", download);
}
