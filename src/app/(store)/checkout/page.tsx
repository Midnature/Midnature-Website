import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout-form";
import { Page, Title } from "@/components/page";
import { getUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function Checkout() {
  const user = await getUser();
  const db = await userClient();
  const [profile, addresses] = user
    ? await Promise.all([db.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(), db.from("addresses").select("*").eq("user_id", user.id).order("is_default", { ascending: false }).order("created_at")])
    : [null, null];
  return <Page><Title>Checkout</Title><CheckoutForm email={user?.email ?? null} name={profile?.data?.full_name ?? null} phone={profile?.data?.phone ?? null} saved={addresses?.data ?? []} /></Page>;
}
