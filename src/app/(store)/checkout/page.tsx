import type { Metadata } from "next";
import { headers } from "next/headers";
import { CheckoutForm } from "@/components/checkout-form";
import { Page, Title } from "@/components/page";
import { getUser } from "@/lib/auth";
import { orderingAllowedHere } from "@/lib/ordering";
import { publicClient } from "@/lib/supabase/public";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/** On a test address only: one jar and one pair to walk through checkout with while nothing is in stock. */
async function sampleItems() {
  const host = ((await headers()).get("host") ?? "").split(":")[0];
  if (process.env.DEPLOYMENT === "production" || orderingAllowedHere() || !(host.endsWith(".workers.dev") || host === "localhost")) return [];
  const { data } = await publicClient().from("products").select("category_id, variants:product_variants(id)").eq("status", "active").eq("club_only", false).order("sort_order").limit(12);
  const first = data?.[0], other = data?.find((p) => p.category_id !== first?.category_id);
  return [first, other].flatMap((p) => p?.variants[0]?.id ?? []);
}

export default async function Checkout() {
  const user = await getUser();
  const db = await userClient();
  const [profile, addresses, tryItems] = await Promise.all([
    user ? db.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle() : null,
    user ? db.from("addresses").select("*").eq("user_id", user.id).order("is_default", { ascending: false }).order("created_at") : null,
    sampleItems(),
  ]);
  return <Page><Title>Checkout</Title><CheckoutForm email={user?.email ?? null} name={profile?.data?.full_name ?? null} phone={profile?.data?.phone ?? null} saved={addresses?.data ?? []} tryItems={tryItems} /></Page>;
}
