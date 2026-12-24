"use client";
import Image from "next/image";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

const RULES: Record<string, { types: string[]; max: number; say: string }> = {
  "product-images": { types: ["image/jpeg", "image/png", "image/webp", "image/avif"], max: 5, say: "JPG, PNG, WebP or AVIF, up to 5 MB" },
  "product-videos": { types: ["video/mp4", "video/webm"], max: 50, say: "MP4 or WebM, up to 50 MB" },
  "ugc-videos": { types: ["video/mp4", "video/webm"], max: 40, say: "MP4 or WebM, up to 40 MB" },
  "lab-reports": { types: ["application/pdf", "image/jpeg", "image/png", "image/webp"], max: 10, say: "PDF or image, up to 10 MB" },
};
export const uploadHint = (bucket: string) => RULES[bucket].say;

/** A smaller WebP copy, made here so pages stay fast without an image service. Null if this browser can't. */
async function shrink(file: File, width: number): Promise<Blob | null> {
  try {
    const pic = await createImageBitmap(file), scale = Math.min(1, width / pic.width);
    const c = document.createElement("canvas");
    c.width = Math.round(pic.width * scale); c.height = Math.round(pic.height * scale);
    c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.82));
    return out?.type === "image/webp" ? out : null;
  } catch { return null; }
}

/** Sends a file straight to Supabase Storage as the signed-in admin; storage policies decide if that's allowed. */
export async function upload(bucket: string, file: File) {
  const r = RULES[bucket];
  if (!r.types.includes(file.type)) throw new Error(`${file.name}: use ${r.say}`);
  if (file.size > r.max * 1024 * 1024) throw new Error(`${file.name} is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${r.max} MB.`);
  const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace("jpeg", "jpg");
  const base = `${new Date().getFullYear()}/${crypto.randomUUID()}`;
  const db = browserClient();
  if (bucket === "product-images") {
    const [large, little] = await Promise.all([shrink(file, 1400), shrink(file, 480)]);
    if (large && little) {
      const put = (name: string, b: Blob) => db.storage.from(bucket).upload(name, b, { contentType: "image/webp", cacheControl: "31536000" });
      const done = await Promise.all([put(`${base}-l.webp`, large), put(`${base}-s.webp`, little)]);
      const failed = done.find((d) => d.error);
      if (failed?.error) throw new Error(`${file.name} didn't upload: ${failed.error.message}`);
      return db.storage.from(bucket).getPublicUrl(`${base}-l.webp`).data.publicUrl;
    }
  }
  const path = `${base}.${ext}`;
  const { error } = await db.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new Error(`${file.name} didn't upload: ${error.message}`);
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** The still picture shown before a video is played. */
export async function uploadPoster(b: Blob) {
  const store = browserClient().storage.from("ugc-videos"), path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`;
  const { error } = await store.upload(path, b, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return store.getPublicUrl(path).data.publicUrl;
}

/** One file inside an ordinary form. */
export function UploadField({ name, bucket, value, label }: { name: string; bucket: string; value?: string | null; label: string }) {
  const [url, setUrl] = useState(value ?? "");
  const [state, set] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <div><span className="mb-1 block text-sm font-medium">{label}</span><input type="hidden" name={name} value={url} />
      <div className="flex flex-wrap items-center gap-3">
        {url && (bucket === "lab-reports" ? <a href={url} target="_blank" rel="noreferrer" className="link text-sm">Open file</a> : <span className="relative size-14 overflow-hidden rounded-lg bg-sand"><Image src={url} alt="" fill sizes="56px" className="object-cover" /></span>)}
        <label className="btn-plain has-focus-visible:outline-2">{state.busy ? "Uploading…" : url ? "Replace" : "Choose file"}<input type="file" className="sr-only" accept={RULES[bucket].types.join(",")} disabled={state.busy} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; set({ busy: true }); try { setUrl(await upload(bucket, f)); set({}); } catch (x) { set({ error: (x as Error).message }); } }} /></label>
        {url && <button type="button" className="link text-sm text-bad" onClick={() => setUrl("")}>Remove</button>}
      </div><p className={`mt-1 text-xs ${state.error ? "text-bad" : "text-muted"}`} role={state.error ? "alert" : undefined}>{state.error ?? RULES[bucket].say}</p></div>
  );
}
