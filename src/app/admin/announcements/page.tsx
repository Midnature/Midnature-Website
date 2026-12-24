import { deleteAnnouncement, saveAnnouncement, saveBar } from "../actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { localValue } from "@/lib/local-time";
import { must } from "@/lib/must";

export const metadata = { title: "Announcements" };
type A = { id: string; label: string | null; message: string; code: string | null; link_url: string | null; link_label: string | null; starts_at: string | null; ends_at: string | null; is_active: boolean; sort_order: number };
const form = (a?: A) => (
  <ActionForm action={saveAnnouncement} resetOnOk={!a}>{a && <input type="hidden" name="id" value={a.id} />}
    <div className="grid gap-4 sm:grid-cols-[1fr_2fr]"><Field label="Gold label (optional)"><input className="field" name="label" maxLength={40} placeholder="Harvest alert" defaultValue={a?.label ?? ""} /></Field><Field label="Message"><input className="field" name="message" required maxLength={160} defaultValue={a?.message} /></Field></div>
    <div className="grid gap-4 sm:grid-cols-3"><Field label="Coupon code to copy"><input className="field uppercase" name="code" maxLength={24} defaultValue={a?.code ?? ""} /></Field><Field label="Button link"><input className="field" name="link_url" placeholder="/shop" defaultValue={a?.link_url ?? ""} /></Field><Field label="Button words"><input className="field" name="link_label" maxLength={40} placeholder="Shop now" defaultValue={a?.link_label ?? ""} /></Field><Field label="Starts"><input className="field" type="datetime-local" name="starts_at" defaultValue={localValue(a?.starts_at)} /></Field><Field label="Ends"><input className="field" type="datetime-local" name="ends_at" defaultValue={localValue(a?.ends_at)} /></Field><Field label="Position"><input className="field" type="number" name="sort_order" defaultValue={a?.sort_order ?? 0} /></Field></div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={a?.is_active ?? true} />Active</label><Submit>Save announcement</Submit></ActionForm>
);
export default async function Announcements() {
  const { supabase: db } = await requireAdmin();
  const [s, list, codes] = await Promise.all([db.from("store_settings").select("*").single().then(must), db.from("announcements").select("*").order("sort_order").order("created_at").then(must), db.from("coupons").select("code").then(must)]);
  const known = new Set(codes.map((c) => c.code));
  return (
    <><PageHead title="Announcements" /><div className="grid items-start gap-6 xl:grid-cols-2">
      <div className="space-y-6"><Panel title="Offer bar" flush>{list.length ? <ul className="divide-y divide-line">{(list as A[]).map((a) => <li key={a.id}><details><summary className="px-4 py-3 hover:bg-gold-wash">{a.message} {!a.is_active && <Badge value="off" />}{a.code && !known.has(a.code) && <span className="block text-sm text-bad">There&apos;s no coupon called {a.code}. Add it, or customers will see it fail.</span>}</summary><div className="border-t border-line bg-cream p-4">{form(a)}<ActionForm action={deleteAnnouncement} confirm="Delete this announcement?" className="mt-4"><input type="hidden" name="id" value={a.id} /><Submit className="link text-sm text-bad">Delete announcement</Submit></ActionForm></div></details></li>)}</ul> : <Empty>No announcements yet.</Empty>}</Panel><Panel title="Add an announcement">{form()}</Panel></div>
      <Panel title="How the bars look"><ActionForm action={saveBar}><label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={s.announcement_enabled} />Show the offer bar</label><div className="grid grid-cols-2 gap-4"><Field label="Offer bar colour"><input className="field h-11 p-1!" type="color" name="background" defaultValue={s.announcement_background} /></Field><Field label="Words colour"><input className="field h-11 p-1!" type="color" name="color" defaultValue={s.announcement_color} /></Field></div><Field label="Scrolling strip" hint="One short line each, up to 12. Leave empty to hide it. Free delivery is added by itself. Only claim what you can show."><textarea className="field" name="marquee" rows={6} defaultValue={s.marquee.join("\n")} /></Field><Submit>Save</Submit></ActionForm></Panel></div></>
  );
}
