"use client";
import { newsMark } from "@/lib/news";
import { AnimatePresence, MotionConfig } from "framer-motion";
import * as m from "framer-motion/m";
import { Headset, Mail, Minus, SendHorizontal, Tag, ThumbsDown, ThumbsUp, Truck } from "lucide-react";
import Image from "next/image";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Drawing } from "@/components/drawing";
import { mailto } from "@/lib/contact";
import { cartActions, useCart } from "@/lib/cart";
import { date, dateTime, rupees } from "@/lib/format";
import type { Card, ChatState, OrderCard } from "@/lib/support/types";

const QUICK = [["Help me choose", "Help me choose the right honey"], ["Compare the honeys", "Compare all your honeys"], ["Combos and basket", "Tell me about your combos and the Big Basket"], ["Explore products", "Show me your products"], ["Current offers", "What offers do you have right now?"], ["Track my order", null], ["Talk to support", null]] as const;
const post = async (path: string, data?: object) => {
  const res = await fetch(`/api/chat${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data ?? {}) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "That didn't send. Try again.");
};
const box = "rounded-2xl border border-line bg-white p-4";
const small = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50";

function MiniForm({ children, button, onSend }: { children: React.ReactNode; button: string; onSend: (f: Record<string, string>) => Promise<void> }) {
  const [state, set] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <form className={`${box} space-y-3`} onSubmit={async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; set({ busy: true }); try { await onSend(f); set({}); } catch (x) { set({ error: (x as Error).message }); } }}>
      {children}
      <button className={`${small} w-full bg-brand text-white hover:bg-leaf`} disabled={state.busy}>{state.busy ? "One moment…" : button}</button>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
    </form>
  );
}
const Input = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block text-sm font-medium">{label}<input {...p} className="field mt-1 rounded-lg" /></label>;

const STEPS = [["confirmed", "Placed"], ["processing", "Processing"], ["packed", "Packed"], ["shipped", "Shipped"], ["out_for_delivery", "Out for delivery"], ["delivered", "Delivered"]];
function OrderView({ o }: { o: OrderCard }) {
  const at = STEPS.findIndex(([k]) => k === o.stage);
  const latest = o.updates[0];
  return (
    <div className={`${box} space-y-3 text-sm`}>
      <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{o.number}</p><p className="text-muted">{date(o.placed)}, {rupees(o.total)}</p></div><span className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-gold-light">{o.stage_label}</span></div>
      {at >= 0 && <div><div className="flex gap-1" role="img" aria-label={`Step ${at + 1} of ${STEPS.length}: ${o.stage_label}`}>{STEPS.map(([k], i) => <span key={k} className={`h-1.5 flex-1 rounded-full ${i <= at ? "bg-gold" : "bg-sand"}`} />)}</div></div>}
      <ul>{o.items.map((i) => <li key={i}>{i}</li>)}</ul>
      <dl className="space-y-1 border-t border-line pt-3">{([["Payment", o.payment], ["Courier", o.courier], ["Tracking number", o.tracking], ["Expected by", o.expected && date(o.expected)]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
      {latest && <p className="rounded-lg bg-wash p-2.5"><span className="font-medium">Latest update:</span> {latest.label}{latest.note && `. ${latest.note}`}<span className="block text-muted">{dateTime(latest.at)}</span></p>}
      {o.url && <a href={o.url} target="_blank" rel="noopener noreferrer" className={`${small} bg-gold text-brand-dark hover:bg-gold-light`}><Truck aria-hidden size={15} />Follow the parcel</a>}
    </div>
  );
}

function CardView({ card: c, live, state, refresh, send }: { card: Card; live: boolean; state: ChatState; send?: (m: string) => void; refresh: () => Promise<void> }) {
  const [done, setDone] = useState(false);
  if (c.type === "products") return (
    <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">{c.items.map((p) => { const v = p.sizes.find((s) => s.available > 0) ?? p.sizes[0]; return (
      <li key={p.slug} className="w-48 shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-white"><Link href={`/products/${p.slug}`} className="block">
        <span className="relative block aspect-[6/5] bg-sand">{p.image ? <Image src={p.image} alt="" fill sizes="192px" className="object-cover" /> : <><span className="absolute inset-0 bg-gold-wash" /><Drawing name="grass" className="inset-x-0 bottom-0 h-2/3 w-full opacity-30" /></>}</span>
        <span className="block p-3"><span className="display block text-[0.95rem] leading-snug">{p.name}</span>{p.soon || !v ? <span className="mt-1 block text-sm text-honey">Coming soon</span> : <span className="mt-1 block text-sm"><strong>{rupees(v.price)}</strong>{v.mrp > v.price && <s className="ml-1.5 text-muted">{rupees(v.mrp)}</s>}<span className="block text-muted">{v.available > 0 ? p.sizes.map((s) => s.label).join(", ") : "Out of stock"}</span></span>}</span></Link></li>); })}</ul>
  );
  if (c.type === "add") return (
    <div className={`${box} flex items-center gap-3`}><span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-sand">{c.image && <Image src={c.image} alt="" fill sizes="56px" className="object-cover" />}</span><div className="min-w-0 flex-1 text-sm"><p className="font-semibold">{c.quantity} × {c.name}</p><p className="text-muted">{c.label}, {rupees(c.price)} each</p></div>
      {done ? <Link href="/checkout" className={`${small} bg-gold text-brand-dark`}>Check out</Link> : <button className={`${small} bg-brand text-white hover:bg-leaf`} onClick={() => { cartActions.add(c.variant_id, c.quantity); setDone(true); }}>Add to cart</button>}</div>
  );
  if (c.type === "coupon") return <div className={`${box} flex items-center justify-between gap-3 border-dashed border-gold`}><p className="text-sm"><strong className="flex items-center gap-1.5"><Tag aria-hidden size={14} />{c.code}</strong>{c.text}</p>{done ? <Link href="/cart" className={`${small} bg-gold text-brand-dark`}>See cart</Link> : <button className={`${small} bg-brand text-white hover:bg-leaf`} onClick={() => { cartActions.setCoupon(c.code); setDone(true); }}>Apply</button>}</div>;
  if (c.type === "order") return <OrderView o={c.order} />;
  if (c.type === "links") return <div className="flex flex-wrap gap-2">{c.items.map((l) => <Link key={l.href} href={l.href} className={`${small} border border-gold bg-white hover:bg-gold-wash`}>{l.label}</Link>)}</div>;
  if (!live) return null; // old forms disappear once the chat has moved on
  if (c.type === "replies") return <div className="flex flex-wrap gap-2">{c.items.map((r) => <button key={r} onClick={() => send?.(r)} className={`${small} border border-gold bg-white hover:bg-gold-wash`}>{r}</button>)}</div>;
  if (c.type === "track") return <MiniForm button="Find my order" onSend={async (f) => { await post("/track", { number: f.number, phone: f.phone }); await refresh(); }}><Input label="Order number" name="number" required autoComplete="off" placeholder="MN261224-ABC234" /><Input label="Phone number on the order" name="phone" type="tel" required autoComplete="tel" /></MiniForm>;
  if (c.type === "code") return <MiniForm button="Show my order" onSend={async (f) => { await post("/verify", { code: f.code }); await refresh(); }}><Input label="6-digit code from your email" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" /><p className="text-xs text-muted">Nothing after a minute? Check spam, and that the order number and phone are right.</p></MiniForm>;
  if (c.type === "handoff" && state.human) return <Handoff state={state} reason={c.reason} refresh={refresh} />;
  return null;
}

const Handoff = ({ state, reason, refresh }: { state: ChatState; reason?: string; refresh: () => Promise<void> }) => (
  <MiniForm button="Send to the team" onSend={async (f) => { await post("/handoff", f); await refresh(); }}>
    <p className="flex items-center gap-2 text-sm font-semibold"><Headset aria-hidden size={16} className="text-honey" />Talk to a person</p>
    <Input label="Your name" name="name" required defaultValue={state.contact.name ?? ""} autoComplete="name" /><Input label="Email" name="email" type="email" required defaultValue={state.contact.email ?? ""} autoComplete="email" /><Input label="Phone (optional)" name="phone" type="tel" defaultValue={state.contact.phone ?? ""} autoComplete="tel" />
    <label className="block text-sm font-medium">What do you need?<textarea name="message" required minLength={5} maxLength={2000} rows={3} defaultValue={reason} className="field mt-1 rounded-lg" /></label><p className="text-xs text-muted">This chat is shared with our team so you don&apos;t have to repeat yourself.</p>
  </MiniForm>
);

export function ChatWidget({ welcome, nudge: mayNudge, email }: { welcome: string; nudge: boolean; email: string }) {
  const path = usePathname();
  const cart = useCart();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ChatState | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<"track" | "handoff" | null>(null);
  const [nudge, setNudge] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setState(json);
    } catch (e) { setError((e as Error).message || "Chat didn't load. Check your connection."); }
  }, []);
  const show = useCallback((on: boolean) => { setOpen(on); setNudge(false); try { sessionStorage.setItem("mn-chat-open", on ? "1" : "0"); sessionStorage.setItem("mn-chat-nudged", "1"); } catch {} if (on) load(); }, [load]);

  useEffect(() => { const ask = () => show(true); window.addEventListener("mn-chat", ask); return () => window.removeEventListener("mn-chat", ask); }, [show]);
  useEffect(() => { // stay open from page to page
    let was = false; try { was = sessionStorage.getItem("mn-chat-open") === "1"; } catch {}
    if (!was) return;
    const t = setTimeout(() => show(true), 0);
    return () => clearTimeout(t);
  }, [show]);
  useEffect(() => { // one quiet offer of help a visit, only where people are deciding
    if (!mayNudge || open || !/^\/(products|collections|shop|cart|checkout)/.test(path)) return;
    try { if (sessionStorage.getItem("mn-chat-nudged")) return; } catch { return; }
    const t = setTimeout(() => { setNudge(true); try { sessionStorage.setItem("mn-chat-nudged", "1"); } catch {} }, path.startsWith("/checkout") ? 60000 : 35000);
    return () => clearTimeout(t);
  }, [open, path, mayNudge]);
  const status = state?.status;
  useEffect(() => { // a person may be typing back
    if (!open || (status !== "waiting" && status !== "human")) return;
    let last: string | null = null, at = 0, busy = false;
    const t = setInterval(async () => {
      if (document.hidden || busy) return;
      busy = true;
      const mark = await newsMark("/api/chat/news");
      if (!mark || mark !== last || Date.now() - at > 60000) { // once a minute it loads anyway, in case
        last = mark; at = Date.now(); // read before loading, so a message arriving in between shows next time
        await load();
      }
      busy = false;
    }, 4000);
    return () => clearInterval(t);
  }, [open, status, load]);
  const count = state?.messages.length ?? 0;
  useEffect(() => { const el = log.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [count, pending, form, open]);
  useEffect(() => { if (open && window.matchMedia("(min-width: 640px)").matches) field.current?.focus(); }, [open]);

  async function send(message: string) {
    const m = message.trim();
    if (!m || pending) return;
    setPending(m); setText(""); setError(null); setForm(null);
    try { await post("", { message: m, page: path, cart: { items: cart.items, coupon: cart.coupon } }); await load(); }
    catch (e) { setError((e as Error).message); setText(m); }
    setPending(null);
  }
  const refresh = async () => { setForm(null); await load(); };
  const messages = state?.messages ?? [];
  const person = status === "human" || status === "waiting";
  // On checkout the button sits higher so it never covers the pay button on a phone.
  const lift = path.startsWith("/checkout") || path.startsWith("/cart") ? "bottom-4 max-sm:bottom-20" : "bottom-4";

  return (
    <MotionConfig reducedMotion="user">
      <div className={`fixed right-4 z-40 ${lift} ${open ? "max-sm:hidden" : ""}`}>
        <AnimatePresence>{nudge && !open && <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute right-0 bottom-full mb-3 w-64 rounded-2xl border border-gold/60 bg-white p-4 shadow-lg"><p className="text-sm">{path.startsWith("/checkout") ? "Stuck on something? I can help you finish your order." : "Not sure which honey is yours? Tell me what you like, and I'll help you find it."}</p><div className="mt-3 flex gap-2"><button className={`${small} bg-brand text-white`} onClick={() => show(true)}>Get help</button><button className={`${small} text-muted`} onClick={() => setNudge(false)}>No thanks</button></div></m.div>}</AnimatePresence>
        {!open && <button onClick={() => show(true)} aria-label="Open chat with MIHI" className="relative grid size-16 place-items-center overflow-hidden rounded-full border-2 border-gold bg-gold-wash shadow-[0_10px_30px_-8px_rgba(16,52,42,0.7)] transition-transform hover:scale-105"><Image src="/images/mihi-face.jpg" alt="" fill sizes="64px" className="object-cover" /></button>}
      </div>
      <AnimatePresence>
        {open && (
          <m.section role="dialog" aria-label="Chat with MIHI, MIDNATURE's shopping assistant" onKeyDown={(e) => { if (e.key === "Escape") show(false); }} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.3, ease: [0.22, 0.8, 0.3, 1] }}
            className="fixed z-50 flex flex-col overflow-hidden border-gold bg-cream shadow-2xl max-sm:inset-0 sm:right-4 sm:bottom-4 sm:h-[min(42rem,calc(100dvh-2rem))] sm:w-[25rem] sm:rounded-3xl sm:border">
            <header className="forest flex items-center gap-3 px-4 py-3 text-white"><span className="relative size-11 shrink-0 overflow-hidden rounded-full border border-gold/60 bg-gold-wash"><Image src="/images/mihi-face.jpg" alt="" fill sizes="44px" className="object-cover" /></span><div className="flex-1"><p className="font-serif text-lg leading-tight font-bold">{status === "human" ? "MIDNATURE team" : "MIHI"}</p><p className="text-xs text-white/80">{status === "human" ? "A person from our team is helping" : status === "waiting" ? "Waiting for our team" : "MIDNATURE's automated shopping assistant"}</p></div><button onClick={() => show(false)} aria-label="Minimise chat" className="rounded-full p-2 hover:bg-white/15"><Minus aria-hidden /></button></header>
            <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 border-b border-line bg-white px-4 py-2 text-xs"><a className="link inline-flex items-center gap-1.5" href={mailto(email, "Question for MIDNATURE")}><Mail aria-hidden size={14} className="text-honey" />{email}</a><a className="link" href={mailto(email, "Help with my order", "Order number: \nWhat went wrong: ")}>Problem with an order?</a></p>
            <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
              <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white p-4 whitespace-pre-line shadow-sm">{welcome}</div>
              {messages.map((m, i) => { const live = i === messages.length - 1 && !pending; return (
                <div key={m.id} className="space-y-3">
                  {m.role === "system" ? <p className="rounded-xl bg-gold-wash p-3 text-center text-sm">{m.body}</p> : m.role === "customer" ? <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 break-words whitespace-pre-line text-white">{m.body}</p> : m.body && (
                    <div className="max-w-[88%]">{m.role === "agent" && <p className="mb-1 text-xs font-semibold text-honey">MIDNATURE team</p>}<p className={`w-fit rounded-2xl rounded-tl-sm px-4 py-2.5 break-words whitespace-pre-line shadow-sm ${m.role === "agent" ? "border border-gold bg-white" : "bg-white"}`}>{m.body}</p>
                      {m.role === "assistant" && live && <div className="mt-1 flex gap-1 text-muted">{([true, false] as const).map((v) => <button key={String(v)} aria-label={v ? "This helped" : "This didn't help"} aria-pressed={m.helpful === v} className="rounded-full p-1.5 hover:bg-white aria-pressed:text-honey" onClick={async () => { setState((s) => s && { ...s, messages: s.messages.map((x) => (x.id === m.id ? { ...x, helpful: v } : x)) }); await post("/feedback", { id: m.id, helpful: v }).catch(() => {}); }}>{v ? <ThumbsUp aria-hidden size={14} /> : <ThumbsDown aria-hidden size={14} />}</button>)}</div>}</div>)}
                  {m.cards.map((c, n) => <CardView key={n} card={c} live={live && !form} state={state!} refresh={refresh} send={send} />)}
                </div>); })}
              {messages.length === 0 && !pending && !form && <div className="flex flex-wrap gap-2">{QUICK.filter(([n]) => n !== "Talk to support" || state?.human !== false).map(([name, m]) => <button key={name} className={`${small} border border-gold bg-white hover:bg-gold-wash`} onClick={() => (m ? send(m) : name === "Track my order" ? (state?.signedIn ? send("Where is my order?") : setForm("track")) : setForm("handoff"))}>{name}</button>)}</div>}
              {pending && <><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 break-words whitespace-pre-line text-white">{pending}</p>{!person && <div role="status" className="flex w-fit gap-1.5 rounded-2xl rounded-tl-sm bg-white px-4 py-4 shadow-sm"><span className="sr-only">MIHI is typing</span>{[0, 1, 2].map((d) => <m.span key={d} aria-hidden="true" className="size-2 rounded-full bg-gold" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: d * 0.18 }} />)}</div>}</>}
              {state && form === "track" && <CardView card={{ type: "track" }} live state={state} refresh={refresh} />}
              {state && form === "handoff" && <Handoff state={state} refresh={refresh} />}
              {status === "waiting" && <button className="link mx-auto block text-sm" onClick={async () => { await post("/resume").catch(() => {}); await load(); }}>Keep chatting with MIHI meanwhile</button>}
              {error && <p role="alert" className="rounded-xl bg-bad-wash p-3 text-sm text-bad">{error}</p>}
            </div>
            <form className="border-t border-line bg-white p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <div className="flex items-end gap-2"><label htmlFor="chat-text" className="sr-only">Your message</label><textarea ref={field} id="chat-text" rows={1} maxLength={1000} value={text} placeholder="Ask in English or हिन्दी" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} className="field max-h-28 min-h-11 flex-1 resize-none rounded-2xl! field-sizing-content" /><button aria-label="Send" disabled={!text.trim() || !!pending} className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-brand-dark transition-colors hover:bg-gold-light disabled:opacity-40"><SendHorizontal aria-hidden size={19} /></button></div>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted"><p>{person ? "Messages go to our team" : "Don't share card, bank or OTP details here."}</p>{!person && state?.human && <button type="button" className="link shrink-0" onClick={() => setForm("handoff")}>Talk to a person</button>}</div>
            </form>
          </m.section>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
