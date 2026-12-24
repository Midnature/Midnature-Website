"use server";
import { requireAdmin } from "@/lib/auth";
import { canStart, getStatus, startBackup, startRestore, type Restore } from "@/lib/backups";
import { dbMessage, type FormState } from "@/lib/server-utils";

/** Written before anything starts, so there is always a record of who asked. */
async function record(action: string, id: string | null, details: object) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_log", { p_action: action, p_entity: "backups", p_id: id, p_changes: details });
  return error ? dbMessage(error) : null;
}

export async function backUpNow(): Promise<FormState> {
  await requireAdmin();
  if (!canStart()) return { error: "The button isn't connected yet. Add BACKUP_GITHUB_TOKEN in Cloudflare." };
  const s = await getStatus().catch(() => null);
  if (s?.runs[0]?.status === "running" && Date.now() - new Date(s.runs[0].started).getTime() < 45 * 60000) return { error: "A backup is already running." };
  const failed = (await record("backup", null, { kind: "manual" })) ?? (await startBackup("manual", "admin"));
  return failed ? { error: failed } : { ok: "Asked GitHub to start. It takes a few minutes, and only counts once it says Verified below.", at: Date.now() };
}

export async function restoreBackup(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(f.get("backup")), target = String(f.get("target")) as Restore["target"], what = String(f.get("what")), typed = String(f.get("confirm") ?? "").trim();
  if (!["rehearsal", "staging", "production"].includes(target) || !["everything", "database", "files"].includes(what)) return { error: "Choose what to restore and where" };
  if (!canStart()) return { error: "Restoring from here isn't connected yet. Add BACKUP_GITHUB_TOKEN in Cloudflare, or use GitHub directly." };
  // The live shop needs the exact words here, and restore.mjs checks them again before it touches anything.
  if (target === "production" && typed !== `RESTORE ${id}`) return { error: `Nothing was started. To replace the live shop's records, type exactly: RESTORE ${id}` };
  const run = (await getStatus()).runs.find((r) => r.id === id);
  if (!run || run.status !== "verified" || !run.folder) return { error: "Only a verified backup that is still in the store can be restored" };
  const failed = (await record("restore", id, { target, what })) ?? (await startRestore(id, target, what, target === "production" ? typed : ""));
  return failed ? { error: failed } : { ok: `Asked GitHub to start. ${target === "production" ? "It saves the shop as it is now, then restores. " : ""}Follow it below.`, at: Date.now() };
}
