import { NextResponse } from "next/server";
import { safeNext } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { userClient } from "@/lib/supabase/server";

/** Where the links in Supabase's emails land. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const supabase = await userClient();
  const code = q.get("code");
  const hash = q.get("token_hash");
  const type = q.get("type");
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : hash && (type === "signup" || type === "recovery" || type === "email" || type === "email_change")
      ? await supabase.auth.verifyOtp({ token_hash: hash, type })
      : { error: true };
  const next = safeNext(q.get("next"));
  if (!error) await supabase.rpc("claim_guest_orders").then(({ error: e }) => e && console.error("Guest orders not joined", e.message));
  return NextResponse.redirect(siteUrl() + (error ? `/login?problem=link&next=${encodeURIComponent(next)}` : next));
}
