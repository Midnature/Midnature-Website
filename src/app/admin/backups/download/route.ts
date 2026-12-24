import { requireAdmin } from "@/lib/auth";
import { downloadLink, isKey } from "@/lib/backups";

/** Checks for an admin, writes it in the activity log, then hands over to a private link that lasts five minutes. */
export async function GET(request: Request) {
  const { supabase } = await requireAdmin();
  const q = new URL(request.url).searchParams, key = q.get("key") ?? "";
  if (!isKey(key)) return new Response("Unknown file", { status: 400 });
  const { error } = await supabase.rpc("admin_log", { p_action: "download", p_entity: "backups", p_id: key.slice(0, 200), p_changes: { file: q.get("name")?.slice(0, 200) ?? key } });
  if (error) return new Response("The download couldn't be recorded, so it wasn't started", { status: 500 });
  const id = /\d{8}T\d{6}Z/.exec(key)?.[0];
  return new Response(null, { status: 303, headers: { location: await downloadLink(key, id ? `MIDNATURE-${id}-${key.split("/").pop()}` : q.get("name") ?? "file"), "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
}
