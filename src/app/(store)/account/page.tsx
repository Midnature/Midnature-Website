import type { Metadata } from "next";
import Link from "@/components/link";
import { addressAction, clubAction, saveAddress, saveProfile } from "../actions";
import { logout } from "@/app/auth/actions";
import { Page } from "@/components/page";
import { ActionForm, Field, Submit } from "@/components/form";
import { Badge, Empty, Panel } from "@/components/ui";
import { isAdmin, requireUser } from "@/lib/auth";
import { date, rupees, today } from "@/lib/format";
import { STATES } from "@/lib/states";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export default async function Account() {
  const { user, supabase: db } = await requireUser("/account");
  // Filtered by owner as well as by RLS, because an admin's RLS would show everyone's.
  const [profile, addresses, orders, admin, club] = await Promise.all([
    db.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
    db.from("addresses").select("*").eq("user_id", user.id).order("is_default", { ascending: false }).order("created_at"),
    db.from("orders").select("id, order_number, created_at, status, total_paise").eq("user_id", user.id).neq("status", "expired").order("created_at", { ascending: false }).limit(100),
    isAdmin(),
    db.from("club_members").select("id, status, next_order_on, ends_on, plan:club_plans(name)").eq("user_id", user.id).neq("status", "cancelled").order("created_at"),
  ]);
  return (
    <Page><div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="h-section">Your account</h1><p className="text-muted">{user.email}</p></div>
        <div className="flex gap-2">{admin && <Link href="/admin" className="btn-plain">Admin</Link>}<form action={logout}><button className="btn-plain">Sign out</button></form></div></div>
      <Panel title="Orders" flush>
        {orders.data?.length ? <table className="table-x"><thead><tr><th>Order</th><th>Date</th><th>Status</th><th className="num">Total</th></tr></thead><tbody>{orders.data.map((o) => <tr key={o.id}><td><Link className="link" href={`/account/orders/${o.id}`}>{o.order_number}</Link></td><td>{date(o.created_at)}</td><td><Badge value={o.status} /></td><td className="num">{rupees(o.total_paise)}</td></tr>)}</tbody></table> : <Empty>No orders yet. <Link href="/shop" className="link">Shop honey and ghee</Link></Empty>}
      </Panel>
      {!!club.data?.length && <Panel title="Harvest Club"><ul className="divide-y divide-line">{(club.data as unknown as { id: string; status: string; next_order_on: string; ends_on: string | null; plan: { name: string } | null }[]).map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{m.plan?.name ?? "Your plan"} <Badge value={m.status} /></p><p className="text-sm text-muted">{m.ends_on && m.ends_on < today() ? `Ended on ${date(m.ends_on)}` : m.status === "active" ? `Next delivery is ordered on ${date(m.next_order_on)}${m.ends_on ? `. Runs until ${date(m.ends_on)}` : ""}` : "No deliveries while paused"}</p></div>
        <ActionForm action={clubAction} className="flex flex-wrap items-center gap-4 text-sm"><input type="hidden" name="id" value={m.id} />{m.status === "active" ? <><Submit className="link" name="do" value="skip">Skip next</Submit><Submit className="link" name="do" value="pause">Pause</Submit></> : <Submit className="link" name="do" value="resume">Resume</Submit>}<Submit className="link text-bad" name="do" value="cancel">Cancel plan</Submit></ActionForm></li>)}</ul></Panel>}
      <div className="grid gap-8 md:grid-cols-2">
        <Panel title="Your details"><ActionForm action={saveProfile}><Field label="Full name"><input className="field" name="full_name" required defaultValue={profile.data?.full_name ?? ""} autoComplete="name" /></Field><Field label="Phone"><input className="field" name="phone" type="tel" defaultValue={profile.data?.phone ?? ""} autoComplete="tel" /></Field><Submit>Save details</Submit></ActionForm></Panel>
        <Panel title="Addresses">
          <ul className="mb-6 space-y-4 text-sm">{addresses.data?.map((a) => <li key={a.id}><p className="font-medium">{a.full_name}{a.is_default && <span className="font-normal text-muted"> (default)</span>}</p><p>{[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</p><p>{a.phone}</p>
            <ActionForm action={addressAction} className="mt-1 flex gap-4"><input type="hidden" name="id" value={a.id} />{!a.is_default && <Submit className="link" name="do" value="default">Make default</Submit>}<Submit className="link text-bad" name="do" value="delete">Delete</Submit></ActionForm></li>)}</ul>
          <details open={!addresses.data?.length}><summary className="link text-sm">Add an address</summary>
            <ActionForm action={saveAddress} resetOnOk className="mt-4 space-y-4">
              <Field label="Full name"><input className="field" name="full_name" required autoComplete="name" /></Field><Field label="Mobile number"><input className="field" name="phone" type="tel" required autoComplete="tel" /></Field>
              <Field label="House, street and area"><input className="field" name="line1" required autoComplete="address-line1" /></Field><Field label="Landmark (optional)"><input className="field" name="line2" autoComplete="address-line2" /></Field>
              <div className="grid grid-cols-2 gap-4"><Field label="PIN code"><input className="field" name="pincode" required inputMode="numeric" autoComplete="postal-code" /></Field><Field label="City"><input className="field" name="city" required autoComplete="address-level2" /></Field></div>
              <Field label="State"><select className="field" name="state_code" required defaultValue=""><option value="">Choose</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field><Submit>Save address</Submit>
            </ActionForm>
          </details>
        </Panel>
      </div>
    </div></Page>
  );
}
