import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { joinClub } from "../../actions";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Field, Submit } from "@/components/form";
import { requireUser } from "@/lib/auth";
import { getPlans, getStore } from "@/lib/catalog";
import { rupees } from "@/lib/format";
import { STATES } from "@/lib/states";

export const metadata: Metadata = { title: "Join the Harvest Club", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Join({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plan = (await getPlans()).find((p) => p.id === id);
  if (!plan) notFound();
  const { user, supabase } = await requireUser(`/club/${id}`);
  const [{ data: a }, { settings }] = await Promise.all([supabase.from("addresses").select("*").eq("user_id", user.id).order("is_default", { ascending: false }).limit(1).maybeSingle(), getStore()]);
  return (
    <AuthCard title={`Join ${plan.name}`} wide>
      <p className="mb-6 rounded-xl bg-gold-wash p-4">{rupees(plan.variant.price_paise)} / {plan.period_label}{settings.shipping_fee_paise ? ", plus delivery where it applies" : ""}. Your first delivery is ordered today and you pay in cash when each one arrives. Skip, pause or cancel any time in your account.</p>
      <ActionForm action={joinClub}>
        <input type="hidden" name="plan" value={plan.id} />
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Full name"><input className="field" name="full_name" required defaultValue={a?.full_name} autoComplete="name" /></Field><Field label="Mobile number"><input className="field" name="phone" type="tel" required defaultValue={a?.phone} autoComplete="tel" /></Field></div>
        <Field label="House, street and area"><input className="field" name="line1" required defaultValue={a?.line1} autoComplete="address-line1" /></Field><Field label="Landmark (optional)"><input className="field" name="line2" defaultValue={a?.line2 ?? ""} autoComplete="address-line2" /></Field>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="PIN code"><input className="field" name="pincode" required inputMode="numeric" defaultValue={a?.pincode} autoComplete="postal-code" /></Field><Field label="City"><input className="field" name="city" required defaultValue={a?.city} autoComplete="address-level2" /></Field><Field label="State"><select className="field" name="state_code" required defaultValue={a?.state_code ?? ""}><option value="">Choose</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field></div>
        <Submit className="pill-gold w-full">Join and place first order</Submit>
      </ActionForm>
    </AuthCard>
  );
}
