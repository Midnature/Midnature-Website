"use client";
import { Printer } from "lucide-react";
import { useState } from "react";

/** Opens the browser's print dialog for a PDF without leaving the page. */
export function printPdf(url: string) {
  return new Promise<void>((resolve, reject) => {
    fetch(url).then(async (r) => {
      if (!r.ok || !r.headers.get("content-type")?.includes("pdf")) throw new Error((await r.text()).slice(0, 200) || "That couldn't be made");
      const src = URL.createObjectURL(await r.blob());
      const f = document.createElement("iframe");
      f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      f.src = src;
      f.onload = () => setTimeout(() => {
        try { f.contentWindow!.focus(); f.contentWindow!.print(); } catch { window.open(src, "_blank"); }
        setTimeout(() => { f.remove(); URL.revokeObjectURL(src); }, 120000);
        resolve();
      }, 300);
      document.body.append(f);
    }).catch(reject);
  });
}

export function PrintButton({ url, children, className = "btn-plain" }: { url: string; children: React.ReactNode; className?: string }) {
  const [state, set] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <span><button type="button" className={className} disabled={state.busy} onClick={async () => { set({ busy: true }); try { await printPdf(url); set({}); } catch (e) { set({ error: (e as Error).message }); } }}><Printer aria-hidden size={16} />{state.busy ? "Preparing…" : children}</button>{state.error && <span role="alert" className="block text-sm text-bad">{state.error}</span>}</span>
  );
}
