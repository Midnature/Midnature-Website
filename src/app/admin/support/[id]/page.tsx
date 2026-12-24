import Link from "@/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { replyToChat, saveTicket, setChat } from "../../actions";
import { Live, ToBottom } from "@/components/admin/live";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date, dateTime, rupees } from "@/lib/format";
import { must } from "@/lib/must";
import type { Card } from "@/lib/support/types";

export const metadata = { title: "Conversation" };
type M = { id: number; role: string; body: string; cards: Card[]; helpful: boolean | null; created_at: string; meta: { gap?: string; failed?: boolean } };
type T = { id: string; number: string; status: string; message: string; assigned_to: string | null; note: string | null; created_at: string };
const shown = (c: Card) => c.type === "products" ? `Showed ${c.items.map((p) => p.name).join(", ")}` : c.type === "add" ? `Offered to add ${c.quantity} × ${c.name}, ${c.label}` : c.type === "order" ? `Showed order ${c.order.number} after checking it's theirs` : c.type === "coupon" ? `Offered code ${c.code}` : c.type === "code" ? "Asked for the emailed code" : c.type === "track" ? "Showed the order form" : c.type === "handoff" ? "Offered a person" : c.type === "replies" ? `Suggested: ${c.items.join(", ")}` : `Showed links: ${c.items.map((l) => l.label).join(", ")}`;

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase: db } = await requireAdmin();
  const { data: s } = await db.from("chat_sessions").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();
  const [messages, tickets, admins] = await Promise.all([db.from("chat_messages").select("*").eq("session_id", id).order("id").limit(500).then(must), db.from("support_tickets").select("*").eq("session_id", id).order("created_at", { ascending: false }).then(must), db.from("admin_users").select("user_id").then(must), db.from("chat_sessions").update({ admin_seen_at: new Date().toISOString() }).eq("id", id)]);
  const people = must(await db.from("profiles").select("id, full_name, email").in("id", admins.map((a) => a.user_id)));
  // Orders only for a signed-in customer: a typed email proves nothing.
  const orders = s.user_id ? must(await db.from("orders").select("id, order_number, created_at, status, total_paise").eq("user_id", s.user_id).neq("status", "expired").order("created_at", { ascending: false }).limit(6)) : [];
  const buttons = s.status === "human" ? [["bot", "Hand back to the assistant", "btn-plain"], ["resolve", "Mark resolved", "btn-main"]] : s.status === "resolved" ? [["bot", "Reopen", "btn-plain"]] : [["take", "Take over", "btn-main"], ["resolve", "Mark resolved", "btn-plain"]];
  return (
    <><Live every={4000} news={`/api/admin/chats/news?id=${id}`} /><PageHead title={s.name || s.email || "Visitor"} back={{ href: "/admin/support", label: "Chat support" }}><Badge value={s.status}>{({ bot: "With the assistant", waiting: "Needs a person", human: "With a person", resolved: "Resolved" } as Record<string, string>)[s.status]}</Badge><ActionForm action={setChat} className="flex gap-2"><input type="hidden" name="id" value={id} />{buttons.map(([v, n, c]) => <Submit key={v} name="do" value={v} className={c}>{n}</Submit>)}</ActionForm></PageHead>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="panel flex flex-col"><div className="h-[55vh] space-y-3 overflow-y-auto p-4">
          {(messages as M[]).map((m) => <div key={m.id} className={m.role === "customer" ? "mr-12" : m.role === "system" ? "" : "ml-12"}>{m.role === "system" ? <p className="rounded-md bg-gold-wash p-2 text-center text-xs">{m.body}</p> : <><p className={`rounded-lg p-3 text-sm break-words whitespace-pre-wrap ${m.role === "customer" ? "bg-wash" : m.role === "agent" ? "bg-brand text-white" : "border border-line"}`}>{m.body}</p><p className="mt-0.5 text-xs text-muted">{m.role === "customer" ? "Customer" : m.role === "agent" ? "Team" : "Assistant"}, {dateTime(m.created_at)}{m.helpful !== null && (m.helpful ? ", rated helpful" : ", rated not helpful")}{m.meta.gap && ", didn't have the answer"}{m.meta.failed && ", something went wrong"}</p></>}{m.cards.map((c, i) => <p key={i} className="text-xs text-honey">{shown(c)}</p>)}</div>)}
          <ToBottom on={messages.length} /></div>
          <ActionForm action={replyToChat} resetOnOk className="space-y-3 border-t border-line p-4"><input type="hidden" name="id" value={id} /><Field label="Reply" hint={s.status === "human" ? undefined : "Replying takes the chat over from the assistant"}><textarea className="field" name="body" rows={3} required maxLength={4000} /></Field><Submit>Send reply</Submit></ActionForm></div>
        <div className="space-y-6">
          <Panel title="Customer"><p className="text-sm">{s.name && <>{s.name}<br /></>}{s.email ? <a className="link" href={`mailto:${s.email}`}>{s.email}</a> : "No contact details given"}{s.phone && <><br />{s.phone}</>}<br /><span className="text-muted">{s.user_id ? "Signed in" : "Not signed in: these details aren't verified"}, started {dateTime(s.created_at)}{s.started_on && ` on ${s.started_on}`}</span></p>{orders.length > 0 && <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">{orders.map((o) => <li key={o.id}><Link className="link" href={`/admin/orders/${o.id}`}>{o.order_number}</Link> {date(o.created_at)}, {rupees(o.total_paise)} <Badge value={o.status} /></li>)}</ul>}</Panel>
          {(tickets as T[]).map((t) => <Panel key={t.id} title={t.number} action={<Badge value={t.status} />}><p className="mb-4 text-sm whitespace-pre-wrap">{t.message}</p><ActionForm action={saveTicket}><input type="hidden" name="id" value={t.id} /><div className="grid grid-cols-2 gap-3"><Field label="Status"><select className="field" name="status" key={t.status} defaultValue={t.status}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></Field><Field label="Assigned to"><select className="field" name="assigned_to" key={t.assigned_to} defaultValue={t.assigned_to ?? ""}><option value="">Nobody</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}</select></Field></div><Field label="Private note"><textarea className="field" name="note" rows={2} defaultValue={t.note ?? ""} /></Field><Submit className="btn-plain">Save ticket</Submit></ActionForm></Panel>)}
        </div>
      </div></>
  );
}
