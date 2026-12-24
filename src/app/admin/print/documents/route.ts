import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import type { FileSpec } from "@/lib/pdf/make";
import { must } from "@/lib/must";
import { range } from "@/lib/dates";
import type { Doc } from "@/lib/types";

const NO_STORE = { headers: { "cache-control": "private, no-store" } };
/** Documents by id, or every document of one kind between two dates. */
export async function GET(request: Request) {
  const { supabase: db } = await requireAdmin();
  const q = new URL(request.url).searchParams;
  let query = db.from("documents").select("*").order("issued_at").limit(201);
  if (q.has("ids")) {
    const ids = z.array(z.uuid()).min(1).max(100).safeParse(q.get("ids")!.split(","));
    if (!ids.success) return new Response("Choose up to 100 documents", { status: 400 });
    query = query.in("id", ids.data);
  } else {
    const { from, to } = range(Object.fromEntries(q));
    query = query.eq("kind", q.get("kind") ?? "invoice").gte("issued_at", `${from}T00:00:00+05:30`).lte("issued_at", `${to}T23:59:59.999+05:30`);
  }
  const docs = must(await query) as Doc[];
  if (!docs.length) return new Response("Nothing to print for those dates", { status: 404 });
  if (docs.length > 200) return new Response("That's more than 200 documents. Choose a shorter period.", { status: 400 });
  return Response.json({ make: "documents", docs, thermal: q.get("size") === "thermal", name: docs.length === 1 ? docs[0].number : `MIDNATURE-${q.get("kind") ?? "documents"}` } satisfies FileSpec, NO_STORE);
}
