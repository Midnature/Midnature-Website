"use client";
import { useState } from "react";
import { upload, uploadPoster } from "@/components/admin/upload";
import type { UgcVideo } from "@/components/ugc-videos";

/** Reads the length and takes a still picture before anything is sent. */
async function look(file: File): Promise<{ seconds: number; poster: Blob | null }> {
  const v = document.createElement("video"), url = URL.createObjectURL(file);
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  const wait = (e: string, ms: number) => new Promise<boolean>((r) => { const t = setTimeout(() => r(false), ms); v.addEventListener(e, () => { clearTimeout(t); r(true); }, { once: true }); v.addEventListener("error", () => { clearTimeout(t); r(false); }, { once: true }); });
  try {
    if (!(await wait("loadedmetadata", 15000))) throw new Error("This browser can't open that video. Save it as MP4 (H.264) and try again.");
    if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await wait("durationchange", 5000); } // some WebM files don't say how long they are
    const seconds = v.duration;
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("The length of that video couldn't be read. Save it as MP4 and try again.");
    if (!v.videoWidth) throw new Error("Only the sound of that video can be played here. Save it as MP4 (H.264) and try again.");
    let poster: Blob | null = null;
    const back = wait("seeked", 8000); v.currentTime = Math.min(1, seconds / 3);
    if (await back) {
      const s = Math.min(1, 720 / v.videoWidth), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      poster = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
    }
    return { seconds, poster };
  } finally { URL.revokeObjectURL(url); v.removeAttribute("src"); }
}
export function VideoUpload({ value }: { value?: UgcVideo }) {
  const [v, setV] = useState({ video: value?.video_url ?? "", poster: value?.poster_url ?? "", seconds: value?.duration_seconds ?? 0 });
  const [state, set] = useState<{ busy?: string; error?: string }>({});
  async function choose(f?: File) {
    if (!f) return;
    try {
      set({ busy: "Checking…" });
      if (!["video/mp4", "video/webm"].includes(f.type)) throw new Error("Use an MP4 or WebM video");
      if (f.size > 40 * 1048576) throw new Error(`That video is ${(f.size / 1048576).toFixed(0)} MB. The limit is 40 MB.`);
      const { seconds, poster } = await look(f);
      if (seconds > 60) throw new Error(`That video is ${Math.ceil(seconds)} seconds. The limit is 60.`);
      set({ busy: "Uploading…" });
      const video = await upload("ugc-videos", f);
      setV({ video, seconds: Math.round(seconds * 10) / 10, poster: poster ? await uploadPoster(poster).catch(() => "") : "" });
      set({});
    } catch (e) { set({ error: (e as Error).message }); }
  }
  return (
    <div><input type="hidden" name="video_url" value={v.video} /><input type="hidden" name="poster_url" value={v.poster} /><input type="hidden" name="duration" value={v.seconds} />
      <div className="flex flex-wrap items-center gap-3">{v.video && <video src={v.video} poster={v.poster || undefined} preload="none" className="aspect-[9/16] w-14 rounded-lg bg-brand object-cover" />}<label className="btn-plain has-focus-visible:outline-2">{state.busy ?? (v.video ? "Replace video" : "Choose video")}<input type="file" className="sr-only" accept="video/mp4,video/webm" disabled={!!state.busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
      <p role={state.error ? "alert" : undefined} className={`mt-1 text-xs ${state.error ? "text-bad" : "text-muted"}`}>{state.error ?? "MP4 or WebM, up to 60 seconds and 40 MB. Smaller files start faster on phones."}</p></div>
  );
}
