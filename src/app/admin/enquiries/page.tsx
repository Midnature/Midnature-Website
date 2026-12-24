import { setEnquiry } from "../actions";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Enquiries" };
export default async function Enquiries() {
  const { supabase: db } = await requireAdmin();
  const [list, subs] = await Promise.all([db.from("contact_enquiries").select("*").order("created_at", { ascending: false }).limit(300).then(must), db.from("newsletter_subscribers").select("email").order("created_at", { ascending: false }).then(must)]);
  return <><PageHead title="Enquiries" /><div className="space-y-4">{list.length ? list.map((e) => <Panel key={e.id}><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{e.subject || "No subject"} <Badge value={e.status} /></p><p className="text-sm text-muted">{e.name}, <a className="link" href={`mailto:${e.email}?subject=${encodeURIComponent("Re: " + (e.subject || "Your message to MIDNATURE"))}`}>{e.email}</a>{e.phone && `, ${e.phone}`}, {dateTime(e.created_at)}</p></div><ActionForm action={setEnquiry} confirm={undefined} className="flex items-center gap-4 text-sm"><input type="hidden" name="id" value={e.id} />{e.status === "new" && <Submit className="link" name="do" value="in_progress">Working on it</Submit>}{e.status !== "closed" ? <Submit className="link" name="do" value="closed">Close</Submit> : <><Submit className="link" name="do" value="new">Reopen</Submit><Submit className="link text-bad" name="do" value="delete">Delete</Submit></>}</ActionForm></div><p className="mt-3 max-w-prose whitespace-pre-wrap">{e.message}</p></Panel>) : <div className="panel"><Empty>No messages yet.</Empty></div>}
    <Panel title={`Newsletter list (${subs.length})`}>{subs.length ? <><p className="mb-2 text-sm text-muted">Put these in BCC, or load them into your email tool.</p><textarea readOnly rows={4} className="field" aria-label="Newsletter emails" value={subs.map((s) => s.email).join(", ")} /></> : <p className="text-sm text-muted">Nobody has joined yet.</p>}</Panel></div></>;
}
