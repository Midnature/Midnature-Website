"use client";
import { useState } from "react";
import { restoreBackup } from "@/app/admin/backups/actions";
import { ActionForm, Field, Submit } from "@/components/form";

const WHERE = [
  ["rehearsal", "Practice only", "Restores into a throwaway database, checks every record, then deletes it. Your shop isn't touched."],
  ["staging", "Staging project", "Replaces what's in your separate staging project. Your shop isn't touched."],
  ["production", "The live shop", "Replaces the live shop's records. Orders and changes made after this backup are lost from the shop."],
];
export function RestoreForm({ backups }: { backups: { id: string; name: string }[] }) {
  const [id, setId] = useState(backups[0].id);
  const [where, setWhere] = useState("rehearsal");
  const live = where === "production";
  return (
    <ActionForm action={restoreBackup}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Backup"><select className="field" name="backup" value={id} onChange={(e) => setId(e.target.value)}>{backups.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="What"><select className="field" name="what" defaultValue="everything"><option value="everything">Everything</option><option value="database">Records only</option><option value="files">Photos and videos only</option></select></Field>
      </div>
      <fieldset><legend className="mb-2 text-sm font-medium">Where</legend><div className="space-y-2">{WHERE.map(([v, n, h]) => <label key={v} className={`flex gap-3 rounded-lg border p-3 text-sm ${where === v ? (v === "production" ? "border-bad bg-bad-wash" : "border-gold bg-gold-wash") : "border-line"}`}><input type="radio" name="target" value={v} checked={where === v} onChange={() => setWhere(v)} className="mt-1" /><span className="font-medium">{n}<span className="block font-normal text-muted">{h}</span></span></label>)}</div></fieldset>
      {live && <div className="space-y-3 rounded-lg border border-bad/40 p-4"><p className="text-sm">The shop as it is now is saved first, so you can come back to it. Then the records are replaced in one step: all of them, or none if any check fails. Everyone is signed out, you too. Photos added later are kept.</p><Field label={`Type RESTORE ${id} to go ahead`}><input className="field font-mono" name="confirm" autoComplete="off" autoCapitalize="characters" spellCheck={false} required /></Field></div>}
      <Submit className={live ? "btn-danger" : "btn-main"}>{live ? "Replace the live shop's records" : where === "staging" ? "Restore to staging" : "Practise a restore"}</Submit>
    </ActionForm>
  );
}
