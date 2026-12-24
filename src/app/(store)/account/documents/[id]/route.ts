import { getUser } from "@/lib/auth";
import type { FileSpec } from "@/lib/pdf/make";
import { userClient } from "@/lib/supabase/server";
import type { Doc } from "@/lib/types";

/** A customer's own invoice, receipt or credit note. RLS hides everyone else's. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });
  const { data } = await (await userClient()).from("documents").select("*").eq("id", (await params).id).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  return Response.json({ make: "documents", docs: [data as Doc], thermal: false, name: data.number } satisfies FileSpec, { headers: { "cache-control": "private, no-store" } });
}
