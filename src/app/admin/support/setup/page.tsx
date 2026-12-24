import { deleteFaq, saveAssistant, saveFaq } from "../../actions";
import { Tabs } from "../tabs";
import { ActionForm, Field, Submit } from "@/components/form";
import { Empty, PageHead, Panel } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";
import { DAY_NAMES } from "@/lib/support/hours";

export const metadata = { title: "Assistant and FAQs" };
type F = { id: string; question: string; answer: string; keywords: string; is_active: boolean; sort_order: number };
export default async function Setup({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase: db } = await requireAdmin();
  const [a, faqs] = await Promise.all([db.from("chat_settings").select("*").single().then(must), db.from("chat_faqs").select("*").order("sort_order").order("created_at").then(must)]);
  const check = (name: string, on: boolean, title: string, hint: string) => <label className="flex gap-3 text-sm"><input type="checkbox" name={name} defaultChecked={on} className="mt-1" /><span className="font-medium">{title}<span className="block font-normal text-muted">{hint}</span></span></label>;
  const form = (f?: F) => <ActionForm action={saveFaq} resetOnOk={!f}>{f && <input type="hidden" name="id" value={f.id} />}<Field label="Question"><input className="field" name="question" required maxLength={300} defaultValue={f?.question ?? q} key={f?.id ?? q} /></Field><Field label="Answer"><textarea className="field" name="answer" rows={3} required maxLength={2000} defaultValue={f?.answer} /></Field><Field label="Other ways people ask (optional)" hint="Separate with commas, in any language: award, prize, इनाम"><input className="field" name="keywords" maxLength={500} defaultValue={f?.keywords} /></Field><div className="flex items-end gap-6"><Field label="Position"><input className="field max-w-24" type="number" name="sort_order" defaultValue={f?.sort_order ?? 0} /></Field><label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={f?.is_active ?? true} />In use</label></div><Submit>Save answer</Submit></ActionForm>;
  return (
    <><PageHead title="Chat support" /><Tabs at="Assistant and FAQs" />
      {!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM) && <p role="alert" className="mb-6 rounded-lg bg-warn-wash p-4 text-sm text-warn">Email isn&apos;t connected, so the chat can&apos;t send order codes or email your replies. Add RESEND_API_KEY and EMAIL_FROM.</p>}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Assistant"><ActionForm action={saveAssistant}><div className="space-y-3">{check("chat_enabled", a.chat_enabled, "Show chat on the website", "Off removes the chat button everywhere")}{check("assistant_enabled", a.assistant_enabled, "Let the assistant answer", "Off keeps links, order tracking and your team")}{check("guide_enabled", a.guide_enabled, "Ask before recommending", "It asks about use and taste first. Off suggests products straight away")}{check("nudge_enabled", a.nudge_enabled, "Offer help while people shop", "One small message a visit on product, cart and checkout pages")}{check("human_enabled", a.human_enabled, "Offer a person", "Off sends people to the contact page instead")}</div>
          <Field label="Welcome message"><textarea className="field" name="welcome" rows={5} required defaultValue={a.welcome} /></Field>
          <Field label="Business information" hint="One fact on each line: gifting, bulk orders, how honey is collected. The assistant shows the line that fits the question, word for word. Only write what's true. Products, prices, stock and policies are already known."><textarea className="field" name="business_info" rows={6} maxLength={8000} defaultValue={a.business_info} /></Field>
          <fieldset><legend className="mb-2 text-sm font-medium">When your team answers (India time)</legend><div className="space-y-2">{Object.entries(DAY_NAMES).map(([d, n]) => <div key={d} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2 text-sm"><span>{n}</span><input className="field" type="time" name={`${d}_from`} aria-label={`${n} from`} defaultValue={a.hours[d]?.[0] ?? ""} /><input className="field" type="time" name={`${d}_to`} aria-label={`${n} to`} defaultValue={a.hours[d]?.[1] ?? ""} /></div>)}</div><p className="mt-2 text-xs text-muted">Leave a day empty if you&apos;re closed. Customers are told when to expect a reply from this.</p></fieldset>
          <Field label="How quickly you reply (optional)"><input className="field" name="reply_note" maxLength={200} placeholder="We usually reply within a working day" defaultValue={a.reply_note ?? ""} /></Field><Submit>Save assistant</Submit></ActionForm></Panel>
        <div className="space-y-6"><div id="add" className="scroll-mt-20"><Panel title="Add an FAQ answer">{form()}</Panel></div><Panel title="FAQ answers" flush>{faqs.length ? <ul className="divide-y divide-line">{(faqs as F[]).map((f) => <li key={f.id}><details><summary className="px-4 py-3 hover:bg-gold-wash">{f.question}{!f.is_active && <span className="text-muted"> (not in use)</span>}</summary><div className="border-t border-line bg-cream p-4">{form(f)}<ActionForm action={deleteFaq} confirm="Delete this answer?" className="mt-3"><input type="hidden" name="id" value={f.id} /><Submit className="link text-sm text-bad">Delete answer</Submit></ActionForm></div></details></li>)}</ul> : <Empty>None yet. The assistant shows these word for word when a question matches.</Empty>}</Panel></div>
      </div></>
  );
}
