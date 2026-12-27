"use client";
import { useState } from "react";

export function CourierLabel({ order }: { order: string }) {
  const [s, set] = useState<{ busy?: boolean; error?: string }>({});
  return <span><button type="button" className="btn-plain" disabled={s.busy} onClick={async () => {
    set({ busy: true });
    try {
      const r = await fetch(`/admin/orders/${order}/courier-label`);
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "The label couldn't be downloaded");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob()); a.download = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "label.pdf";
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); set({});
    } catch (e) { set({ error: (e as Error).message }); }
  }}>{s.busy ? "Preparing…" : "Download courier label"}</button>{s.error && <span role="alert" className="mt-1 block text-sm text-bad">{s.error}</span>}</span>;
}
