import type { Metadata } from "next";
import Image from "next/image";
import { honeyBoxAction, saveBirthMonth } from "../../actions";
import { AddItems } from "@/components/add-items";
import { ClubCard } from "@/components/club-card";
import { ActionForm, Submit } from "@/components/form";
import { HoneyBox } from "@/components/honey-box";
import Link from "@/components/link";
import { Page } from "@/components/page";
import { AskAgain } from "@/components/ask-again";
import { Badge, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getClubProducts, getProducts } from "@/lib/catalog";
import { getClub, getSelection, myMembership, yearly } from "@/lib/club";
import { MONTHS } from "@/lib/club-price";
import { date, rupees, today } from "@/lib/format";

export const metadata: Metadata = { title: "Your Harvest Club", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function MyClub({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { user, supabase: db } = await requireUser("/account/club"), { welcome } = await searchParams;
  const [c, m, all, own, pick, box, orders, offers] = await Promise.all([
    getClub(), myMembership(), getProducts(), getClubProducts(), getSelection(), db.from("honey_boxes").select("items, every_months, status, next_on").eq("user_id", user.id).maybeSingle(),
    db.from("orders").select("id, order_number, created_at, status, kind, total_paise, discount_paise, club_offer, is_test").eq("user_id", user.id).not("status", "in", "(expired)").order("created_at", { ascending: false }).limit(50), db.rpc("member_offers"),
  ]);
  if (!c) return null;
  const waiting = orders.data?.find((o) => o.kind === "membership" && o.status === "pending_payment");
  const active = m?.status === "active", every = [...all, ...own];
  const history = orders.data?.filter((o) => o.status !== "pending_payment") ?? [], saved = history.filter((o) => o.club_offer && o.status !== "cancelled").reduce((n, o) => n + o.discount_paise, 0);
  if (!m) return (
    <Page narrow><h1 className="h-section">Harvest Club</h1>
      {welcome && waiting ? <div className="mt-6 rounded-2xl bg-warn-wash p-5"><p className="font-semibold">We&apos;re checking your payment with Razorpay.</p><p className="mt-1 text-sm">This usually takes less than a minute. This page looks again by itself. Please don&apos;t pay twice.</p><AskAgain /></div>
        : <><p className="mt-4 text-lg text-muted">You&apos;re not a member yet. {rupees(c.price_paise)} a {yearly(c)} gets you {c.percent_off}% off our honey and more.</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/harvest-club/join" className="pill-gold">Join the Club</Link><Link href="/harvest-club" className="pill-line">See what&apos;s in it</Link></div></>}
    </Page>
  );
  const facts = [["Status", active ? "Active" : m.status === "cancelled" ? "Cancelled" : "Expired"], ["Member ID", m.member_no], ["Started", date(m.starts_on)], [active ? "Runs until" : "Ended", date(m.ends_on)], ...(m.paid_until && m.ends_on && m.paid_until > m.ends_on ? [["Renewed until", date(m.paid_until)]] : []), ...(m.complimentary ? [["Type", "Complimentary"]] : [])].filter(([, v]) => v);
  const perks: [string, string, boolean][] = [
    [`${c.percent_off}% off our honey`, active ? "On. It comes off by itself while you're signed in." : "Off until you renew", active],
    ["Cash on delivery", !active ? "Off until you renew" : m.cod && m.cod_on ? "On. Choose it at checkout." : !m.cod ? "Confirm your email address to use it" : "Not open yet. We'll switch it on for members soon.", active && m.cod && m.cod_on],
    ...(c.birthday_percent > c.percent_off ? [["Birthday-month treat", !active ? "Off until you renew" : !m.birth_month ? "Tell us your month below" : m.birthday_ready ? `Yours now: your next honey order gets ${c.birthday_percent}% off instead of ${c.percent_off}%.` : m.birth_month === Number(today().slice(5, 7)) ? "Used this year. See you next time!" : `${c.birthday_percent}% off one order in ${MONTHS[m.birth_month - 1]}`, m.birthday_ready] as [string, string, boolean]] : []),
    ["Early access and member packs", own.length ? `${own.length} open to you now` : "Nothing new right now. They'll appear here first.", active && own.length > 0],
  ];
  const choices = all.filter((p) => p.club_discount && p.status !== "coming_soon").sort((a, b) => a.contents.length - b.contents.length).flatMap((p) => p.variants.map((v) => ({ id: v.id, name: p.name, label: v.label, price_paise: v.price_paise, mrp_paise: v.mrp_paise, available: v.available, image: p.images[0]?.url ?? null })));
  const chosen = (pick?.items ?? []).flatMap((i) => { const p = every.find((x) => x.variants.some((v) => v.id === i.variant_id)), v = p?.variants.find((x) => x.id === i.variant_id); return p && v ? [{ p, v, n: i.quantity }] : []; });
  return (
    <Page>
      <p><Link href="/account" className="link text-sm text-muted">Your account</Link></p>
      <h1 className="h-section mt-1 mb-8">{welcome && active ? `Welcome to the club, ${m.full_name.split(" ")[0]}` : "Your Harvest Club"}</h1>
      {m.is_test && <p role="note" className="mb-6 rounded-xl bg-warn-wash p-4 text-sm">This membership was made with a test payment. It stops once the shop takes real payments.</p>}
      <div className="grid items-start gap-8 lg:grid-cols-[27rem_1fr] lg:gap-14">
        <div>
          <ClubCard name={m.full_name} number={m.member_no} until={date(m.ends_on) || "Not running"} dim={active ? undefined : "Ended"} className={active ? "" : "opacity-60 grayscale"} />
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">{facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-semibold">{k === "Status" ? <Badge value={active ? "active" : "cancelled"}>{v}</Badge> : v}</dd></div>)}</dl>
          {m.can_renew ? <div className="mt-6"><Link href="/harvest-club/join" className="pill-gold">{m.status === "cancelled" || m.status === "ended" ? "Join again" : "Renew"} for {rupees(c.price_paise)}</Link><p className="mt-2 text-sm text-muted">{active ? "Your new year starts when this one ends." : "Your membership starts again as soon as the payment is confirmed."}</p></div> : <p className="mt-5 text-sm text-muted">Nothing renews by itself. You can renew from 60 days before the end.</p>}
        </div>
        <div className="space-y-8">
          <section><h2 className="display text-2xl">What&apos;s yours</h2><ul className="mt-3">{perks.map(([t, d, on]) => <li key={t} className="flex items-start justify-between gap-4 border-t border-line py-3.5"><div><p className="font-semibold">{t}</p><p className="text-sm text-muted">{d}</p></div><Badge value={on ? "active" : "closed"}>{on ? "On" : "Off"}</Badge></li>)}</ul>
            {!m.birth_month && active && <ActionForm action={saveBirthMonth} className="mt-3 flex flex-wrap items-end gap-3"><label className="text-sm font-medium">Your birthday month<select className="field mt-1" name="month" required defaultValue=""><option value="">Choose</option>{MONTHS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></label><Submit>Save</Submit><p className="basis-full text-xs text-muted">It can only be set once.</p></ActionForm>}
          </section>
          {!!offers.data?.length && <section><h2 className="display text-2xl">Codes for members</h2><ul className="mt-3 grid gap-3 sm:grid-cols-2">{(offers.data as { code: string; kind: string; value: number; min_order_paise: number; ends_at: string | null }[]).map((o) => <li key={o.code} className="rounded-2xl border border-dashed border-gold bg-gold-wash/60 p-4"><p className="font-serif text-xl font-bold">{o.kind === "percent" ? `${o.value}%` : rupees(o.value)} off</p><p className="mt-1 font-semibold tracking-wide">{o.code}</p><p className="mt-1 text-sm text-muted">{[o.min_order_paise > 0 && `On ${rupees(o.min_order_paise)} or more`, o.ends_at && `Until ${date(o.ends_at)}`, "In place of your member price, when it saves more"].filter(Boolean).join(". ")}.</p></li>)}</ul></section>}
          {active && own.length > 0 && <section><h2 className="display text-2xl">Open to members</h2><ul className="mt-3 divide-y divide-line">{own.map((p) => <li key={p.id} className="flex items-center gap-4 py-3"><span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-sand">{p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="56px" className="object-cover" />}</span><span className="flex-1"><Link href={`/products/${p.slug}`} className="font-semibold hover:underline">{p.name}</Link>{p.members_until && !p.club_only && <span className="block text-sm text-muted">Early access until {date(p.members_until)}</span>}</span></li>)}</ul></section>}
        </div>
      </div>
      {active && (
        <section className="mt-14 grid items-start gap-8 border-t border-line pt-12 lg:grid-cols-[27rem_1fr] lg:gap-14">
          <div><h2 className="h-section">Monthly Honey Box</h2><p className="mt-3 leading-relaxed text-muted">Plan the jars you&apos;d like and how often. When it&apos;s time we remind you, and you buy the box yourself. We never order or charge by ourselves.</p>
            {pick && chosen.length > 0 && <div className="mt-6 rounded-2xl bg-sand p-5"><p className="font-serif text-honey italic">This month&apos;s selection</p><p className="display mt-1 text-xl">{pick.title}</p>{pick.note && <p className="mt-2 text-sm whitespace-pre-line text-muted">{pick.note}</p>}<ul className="mt-3 text-sm">{chosen.map((x) => <li key={x.v.id}>{x.n} × {x.p.name}, {x.v.label}</li>)}</ul><AddItems items={chosen.map((x) => ({ variant_id: x.v.id, quantity: x.n }))} className="pill-green mt-4" ready={chosen.every((x) => x.v.available >= x.n)}>Add to my cart</AddItems></div>}
          </div>
          <HoneyBox choices={choices} percent={c.percent_off} box={box.data && box.data.status !== "cancelled" ? (box.data as { items: { variant_id: string; quantity: number }[]; every_months: number; status: string; next_on: string }) : null} due={!!box.data && box.data.next_on <= today()} suggestion={chosen.filter((x) => choices.some((v) => v.id === x.v.id)).map((x) => ({ variant_id: x.v.id, quantity: x.n }))}
            manage={box.data && box.data.status !== "cancelled" && <ActionForm action={honeyBoxAction} className="flex flex-wrap items-center gap-5 text-sm">{box.data.status === "active" ? <Submit className="link" name="do" value="pause">Pause box</Submit> : <Submit className="link" name="do" value="resume">Resume box</Submit>}<Submit className="link text-bad" name="do" value="cancel">Cancel box</Submit></ActionForm>} />
        </section>
      )}
      <Panel title="Purchase history" className="mt-14" flush action={saved > 0 && <span className="text-sm">You&apos;ve saved <strong>{rupees(saved)}</strong> as a member</span>}>
        {history.length ? <table className="table-x"><thead><tr><th>Order</th><th>Date</th><th>For</th><th className="num">Member saving</th><th className="num">Total</th></tr></thead><tbody>{history.map((o) => <tr key={o.id}><td><Link href={`/account/orders/${o.id}`} className="link">{o.order_number}</Link></td><td>{date(o.created_at)}</td><td>{o.kind === "membership" ? "Harvest Club membership" : "Honey and more"}{o.status === "cancelled" && ", cancelled"}</td><td className="num">{o.club_offer ? rupees(o.discount_paise) : ""}</td><td className="num">{rupees(o.total_paise)}</td></tr>)}</tbody></table> : <p className="p-4 text-sm text-muted">Nothing yet.</p>}
      </Panel>
    </Page>
  );
}
