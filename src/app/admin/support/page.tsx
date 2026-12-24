import Link from "@/components/link";
import { Tabs } from "./tabs";
import { Live } from "@/components/admin/live";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { must } from "@/lib/must";
import { minutesAgo } from "@/lib/format";

export const metadata = { title: "Chat support" };
type S = { id: string; name: string | null; email: string | null; status: string; last_message_at: string; admin_seen_at: string | null; support_tickets: { number: string; status: string }[]; chat_messages: { body: string; role: string }[] };
type Stats = { chats: number; handed_over: number; replies: number; understood: number; failed: number; helpful: number; unhelpful: number; topics: { topic: string; n: number; examples: string[] }[]; gaps: { id: number; session_id: string; question: string; created_at: string }[] };
const WORD: Record<string, string> = { bot: "With the assistant", waiting: "Needs a person", human: "With a person", resolved: "Resolved" };

export default async function Support({ searchParams }: { searchParams: Promise<{ tab?: string; show?: string; q?: string }> }) {
  const s = await searchParams;
  const { supabase: db } = await requireAdmin();
  if (s.tab === "insights") {
    const x = must(await db.rpc("admin_chat_stats", { p_days: 30 })) as Stats;
    const rated = x.helpful + x.unhelpful, top = x.topics[0]?.n ?? 1;
    return (
      <><PageHead title="Chat support" /><Tabs at="Questions and statistics" />
        <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Chats in 30 days", x.chats, `${x.replies} assistant replies`], ["Passed to a person", x.chats ? `${Math.round((x.handed_over / x.chats) * 100)}%` : "None", `${x.handed_over} chats`], ["Rated helpful", rated ? `${Math.round((x.helpful / rated) * 100)}%` : "No ratings", `${rated} ratings`], ["Questions understood", x.replies ? `${Math.round((x.understood / x.replies) * 100)}%` : "None yet", x.failed ? `${x.failed} replies failed` : `${x.replies - x.understood} not answered`]].map(([k, v, h]) => <div key={k} className="panel p-4"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 text-2xl font-semibold">{v}</dd><dd className="text-xs text-muted">{h}</dd></div>)}</dl>
        <p className="mb-6 text-sm text-muted">Each answer you add below makes the assistant better. It works without any AI service, so replies cost nothing.</p>
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Panel title="Questions it couldn't answer" flush>{x.gaps.length ? <ul className="divide-y divide-line">{x.gaps.map((g) => <li key={g.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm"><span>{g.question}<Link className="link block text-muted" href={`/admin/support/${g.session_id}`}>{dateTime(g.created_at)}</Link></span><Link className="btn-plain" href={`/admin/support/setup?q=${encodeURIComponent(g.question)}#add`}>Add answer</Link></li>)}</ul> : <Empty>Nothing yet. When the assistant lacks an answer, the question lands here.</Empty>}</Panel>
          <Panel title="What people ask about">{x.topics.length ? <ul className="space-y-4 text-sm">{x.topics.map((t) => <li key={t.topic}><details><summary className="flex justify-between"><span className="font-medium">{t.topic}</span><span className="tabular-nums">{t.n}</span></summary><ul className="mt-2 space-y-1 text-muted">{t.examples.map((e, i) => <li key={i}>“{e}”</li>)}</ul></details><div className="mt-1 h-1.5 rounded-full bg-sand"><div className="h-full rounded-full bg-gold" style={{ width: `${(t.n / top) * 100}%` }} /></div></li>)}</ul> : <p className="text-sm text-muted">No chats yet.</p>}</Panel>
        </div></>
    );
  }
  let q = db.from("chat_sessions").select("id, name, email, status, last_message_at, admin_seen_at, support_tickets(number, status), chat_messages(body, role)").order("last_message_at", { ascending: false }).order("id", { referencedTable: "chat_messages", ascending: false }).limit(1, { referencedTable: "chat_messages" }).limit(100);
  if (s.show === "live") q = q.gte("last_message_at", minutesAgo(10)); else if (s.show) q = q.eq("status", s.show);
  const term = s.q?.replace(/[^\p{L}\p{N}@.+\- ]/gu, "").trim();
  if (term) q = q.or(`name.ilike."%${term}%",email.ilike."%${term}%",phone.ilike."%${term}%"`);
  const rows = (must(await q) as unknown as S[]).sort((a, b) => Number(b.status === "waiting") - Number(a.status === "waiting"));
  return (
    <><Live every={8000} news="/api/admin/chats/news" /><PageHead title="Chat support" /><Tabs at="Conversations" />
      <form className="mb-4 flex flex-wrap gap-2"><input className="field max-w-xs" name="q" defaultValue={s.q} placeholder="Name, email or phone" aria-label="Search chats" /><select className="field w-auto!" name="show" defaultValue={s.show} aria-label="Show"><option value="">All chats</option><option value="live">Active in the last 10 minutes</option><option value="waiting">Needs a person</option><option value="human">With a person</option><option value="bot">With the assistant</option><option value="resolved">Resolved</option></select><button className="btn-plain">Show</button></form>
      <div className="panel">{rows.length ? <ul className="divide-y divide-line">{rows.map((c) => { const fresh = !c.admin_seen_at || c.admin_seen_at < c.last_message_at; const m = c.chat_messages[0]; return <li key={c.id}><Link href={`/admin/support/${c.id}`} className="grid gap-1 px-4 py-3 hover:bg-gold-wash sm:grid-cols-[1fr_auto]"><span className="min-w-0"><span className={fresh ? "font-semibold" : ""}>{c.name || c.email || "Visitor"}</span> <Badge value={c.status}>{WORD[c.status]}</Badge>{c.support_tickets[0] && <span className="ml-2 text-sm text-muted">{c.support_tickets[0].number}</span>}<span className="block truncate text-sm text-muted">{m ? `${m.role === "customer" ? "" : "Us: "}${m.body}` : "No messages"}</span></span><span className="text-sm text-muted">{dateTime(c.last_message_at)}</span></Link></li>; })}</ul> : <Empty>No chats here.</Empty>}</div></>
  );
}
