import Link from "@/components/link";
import { getStatus, hoursSince, lastGood, missingStore } from "@/lib/backups";

/** Speaks up on the dashboard only when the shop isn't safely backed up. */
export async function BackupAlert() {
  let say = "";
  if (missingStore().length) say = "Your shop isn't being backed up yet.";
  else {
    try {
      const s = await getStatus(), good = lastGood(s);
      if (!good) say = "Your shop has no verified backup yet.";
      else if (hoursSince(good.finished ?? good.started) > 30) say = `The last verified backup is ${Math.round(hoursSince(good.finished ?? good.started) / 24) || 1} days old. They should happen every day.`;
    } catch { say = "The backup store couldn't be read just now."; }
  }
  return say ? <p role="alert" className="mb-6 rounded-lg bg-warn-wash p-4 text-sm text-warn">{say} <Link className="link" href="/admin/backups">Open Backup &amp; Recovery</Link>.</p> : null;
}
