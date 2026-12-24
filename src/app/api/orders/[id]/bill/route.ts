import { z } from "zod";
import { mayOpenBill } from "@/lib/order-access";
import type { FileSpec } from "@/lib/pdf/make";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";
import type { Doc } from "@/lib/types";

/** An order's invoice as the database froze it, for its owner or someone holding a signed pass. No account needed. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const no = () => new Response("This bill can't be opened here. Track the order with your phone number to get it.", { status: 404 });
  if (!z.uuid().safeParse(id).success) return no();
  if (!(await withinLimit("bill", 40, 600))) return new Response("Too many tries. Wait a few minutes and try again.", { status: 429 });
  const db = serviceClient();
  const { data: order } = await db.from("orders").select("id, user_id").eq("id", id).maybeSingle();
  if (!order || !(await mayOpenBill(order, new URL(request.url).searchParams.get("t")))) return no();
  const { data } = await db.from("documents").select("*").eq("order_id", id).eq("kind", "invoice").order("issued_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return new Response("The bill is ready once the order is confirmed.", { status: 404 });
  return Response.json({ make: "documents", docs: [data as Doc], thermal: false, name: data.number } satisfies FileSpec, { headers: { "cache-control": "private, no-store" } });
}
