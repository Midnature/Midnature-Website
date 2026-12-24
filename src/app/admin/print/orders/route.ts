import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import type { PackOrder } from "@/lib/pdf/fulfilment";
import type { FileSpec } from "@/lib/pdf/make";
import { must } from "@/lib/must";
import type { Doc } from "@/lib/types";

const NO_STORE = { headers: { "cache-control": "private, no-store" } };
export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = new URL(request.url).searchParams;
  const ids = z.array(z.uuid()).min(1).max(100).safeParse((q.get("ids") ?? "").split(","));
  if (!ids.success) return new Response("Choose up to 100 orders", { status: 400 });
  const type = q.get("type");
  if (type === "invoice") {
    const docs = must(await db.from("documents").select("*").in("order_id", ids.data).eq("kind", "invoice").order("issued_at")) as Doc[];
    if (!docs.length) return new Response("These orders don't have invoices yet", { status: 404 });
    return Response.json({ make: "documents", docs, thermal: q.get("size") === "thermal", name: docs.length === 1 ? docs[0].number : "MIDNATURE-invoices" } satisfies FileSpec, NO_STORE);
  }
  const [orders, sender] = await Promise.all([
    db.from("orders").select("*, order_items(product_name, variant_label, sku, quantity, refunded_quantity)").in("id", ids.data).order("created_at").then(must),
    db.from("business_settings").select("legal_name, address_line1, address_line2, city, state, pincode, phone").single().then(must),
  ]);
  if (!orders.length) return new Response("Order not found", { status: 404 });
  return Response.json({ make: type === "label" ? "labels" : "packing", name: type === "label" ? "MIDNATURE-labels" : "MIDNATURE-packing-slips", orders: orders as PackOrder[], sender } satisfies FileSpec, NO_STORE);
}
