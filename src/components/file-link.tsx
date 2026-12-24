"use client";
import { useState } from "react";

/** Makes a PDF, Excel or CSV file here in the browser and saves it. */
export function FileLink({ href, children, className = "btn-plain" }: { href: string; children: React.ReactNode; className?: string }) {
  const [state, set] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <span>
      <button type="button" className={className} disabled={state.busy} onClick={async () => {
        set({ busy: true });
        try {
          const { blob, name } = await (await import("@/lib/pdf/make")).makeFile(href);
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = name;
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          set({});
        } catch (e) { set({ error: (e as Error).message }); }
      }}>{state.busy ? "Preparing…" : children}</button>
      {state.error && <span role="alert" className="block text-sm text-bad">{state.error}</span>}
    </span>
  );
}
