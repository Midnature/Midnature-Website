import { deleteVideo, moveVideo, saveVideo } from "../actions";
import { VideoUpload } from "@/components/admin/video-upload";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import type { UgcVideo } from "@/components/ugc-videos";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";

export const metadata = { title: "UGC videos" };
type V = UgcVideo & { is_active: boolean; sort_order: number };
export default async function Videos() {
  const { supabase: db } = await requireAdmin();
  const list = must(await db.from("ugc_videos").select("*").order("sort_order").order("created_at")) as V[];
  const form = (v?: V) => (
    <ActionForm action={saveVideo} resetOnOk={!v}>{v && <input type="hidden" name="id" value={v.id} />}
      <VideoUpload key={`${v?.id ?? "new"}-${list.length}`} value={v} />
      <Field label="Title"><input className="field" name="title" required minLength={2} maxLength={80} defaultValue={v?.title} /></Field><Field label="Caption (optional)"><input className="field" name="caption" maxLength={160} defaultValue={v?.caption ?? ""} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={v?.is_active ?? true} />Show it on the home page</label><Submit>{v ? "Save changes" : "Add video"}</Submit></ActionForm>
  );
  return (
    <><PageHead title="UGC videos" /><p className="mb-4 max-w-2xl text-sm text-muted">Up to 10 videos of 60 seconds or less, shown under the reviews on the home page. Only use videos you have permission to share. Upright videos fit best.</p>
      <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title={`${list.length} of 10`} flush>{list.length ? <ul className="divide-y divide-line">{list.map((v, i) => <li key={v.id} className="p-4"><div className="flex items-start gap-4"><video src={v.video_url} poster={v.poster_url ?? undefined} preload="none" controls className="aspect-[9/16] w-20 shrink-0 rounded-lg bg-brand object-cover" /><div className="min-w-0 flex-1"><p className="font-medium">{v.title} <Badge value={v.is_active ? "active" : "off"}>{v.is_active ? "Shown" : "Hidden"}</Badge></p>{v.caption && <p className="text-sm text-muted">{v.caption}</p>}<p className="text-sm text-muted">{Math.round(v.duration_seconds)} seconds</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><ActionForm action={moveVideo} className="flex gap-4"><input type="hidden" name="id" value={v.id} />{i > 0 && <Submit className="link" name="do" value="up">Move up</Submit>}{i < list.length - 1 && <Submit className="link" name="do" value="down">Move down</Submit>}<Submit className="link" name="do" value={v.is_active ? "hide" : "show"}>{v.is_active ? "Hide" : "Show"}</Submit></ActionForm><ActionForm action={deleteVideo} confirm={`Delete “${v.title}” and its file?`} className=""><input type="hidden" name="id" value={v.id} /><Submit className="link text-bad">Delete</Submit></ActionForm></div></div></div>
          <details className="mt-3 text-sm"><summary className="link">Edit</summary><div className="mt-3 rounded-lg bg-cream p-4">{form(v)}</div></details></li>)}</ul> : <Empty>No videos yet. The section stays off the home page until you add one.</Empty>}</Panel>
        <Panel title="Add a video">{list.length < 10 ? form() : <p className="text-sm text-muted">You have 10 videos. Delete one to add another.</p>}</Panel></div></>
  );
}
