import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { ClubJoin } from "@/components/club-join";
import { privileges } from "@/components/club-parts";
import Link from "@/components/link";
import { requireUser } from "@/lib/auth";
import { canPayOnline } from "@/lib/checkout";
import { getClub, myMembership, yearly } from "@/lib/club";
import { date, rupees } from "@/lib/format";
import { orderingOpen } from "@/lib/ordering";
import { razorpayMode } from "@/lib/razorpay";

export const metadata: Metadata = { title: "Join the Harvest Club", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Join() {
  const { user, supabase } = await requireUser("/harvest-club/join");
  const [c, m, { data: p }, { data: a }, open, pays] = await Promise.all([
    getClub(), myMembership(), supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
    supabase.from("addresses").select("state_code").eq("user_id", user.id).order("is_default", { ascending: false }).limit(1).maybeSingle(), orderingOpen(), canPayOnline(),
  ]);
  if (!c) notFound();
  if (m && !m.can_renew) return <AuthCard title="You're a member"><p>Your membership runs until {date(m.paid_until)}. You can renew it from 60 days before then.</p><Link href="/account/club" className="pill-green mt-6">Open your card</Link></AuthCard>;
  const renew = m?.status === "active" || m?.status === "expired";
  return (
    <AuthCard title={renew ? "Renew your membership" : "Join the Harvest Club"} wide>
      <div className="mb-7 rounded-2xl bg-gold-wash p-5"><p><span className="font-serif text-3xl font-bold">{rupees(c.price_paise)}</span> for one {yearly(c)}</p><p className="mt-1 text-sm">{m?.status === "active" && m.paid_until ? `It starts the day after ${date(m.paid_until)}, so you don't lose any days.` : "It starts as soon as your payment is confirmed."} Paid once. It never renews by itself.</p>
        <ul className="mt-4 grid gap-1.5 text-sm sm:grid-cols-2">{privileges(c).map((x) => <li key={x.t} className="flex items-center gap-2"><x.icon aria-hidden size={16} className="shrink-0 text-honey" />{x.t}</li>)}</ul></div>
      {c.is_open ? <ClubJoin price={c.price_paise} term={yearly(c)} email={user.email ?? ""} name={m?.full_name ?? p?.full_name ?? ""} phone={p?.phone ?? ""} state={a?.state_code ?? ""} month={m?.birth_month ?? null} birthday={c.birthday_percent > c.percent_off} open={open} mode={pays ? razorpayMode() : null} renew={renew} /> : <p role="status">The club isn&apos;t taking new members right now.</p>}
    </AuthCard>
  );
}
