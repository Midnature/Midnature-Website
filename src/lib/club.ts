import "server-only";
import { cache } from "react";
import { today } from "@/lib/format";
import { publicClient } from "@/lib/supabase/public";
import { userClient } from "@/lib/supabase/server";

export type ClubTerms = { is_open: boolean; price_paise: number; term_months: number; percent_off: number; birthday_percent: number };
export const getClub = cache(async (): Promise<ClubTerms | null> => {
  const { data, error } = await publicClient().from("club_settings").select("is_open, price_paise, term_months, percent_off, birthday_percent").maybeSingle();
  if (error) console.error("Club terms not read", error.message);
  return data && { ...data, percent_off: Number(data.percent_off), birthday_percent: Number(data.birthday_percent) };
});
export const yearly = (c: ClubTerms) => (c.term_months === 12 ? "year" : `${c.term_months} months`);

export type Membership = {
  member_no: string; full_name: string; birth_month: number | null; member_since: string; status: "active" | "expired" | "cancelled" | "ended"; starts_on: string | null; ends_on: string | null; paid_until: string | null;
  is_test: boolean | null; complimentary: boolean | null; can_renew: boolean; birthday_ready: boolean; cod: boolean; cod_on: boolean;
};
/** The signed-in person's own membership, worked out by the database. */
export async function myMembership(): Promise<Membership | null> {
  const { data, error } = await (await userClient()).rpc("my_membership");
  if (error) throw new Error(error.message);
  return data as Membership | null;
}
export type Selection = { month: string; title: string; note: string | null; items: { variant_id: string; quantity: number }[] };
export async function getSelection(): Promise<Selection | null> {
  const { data } = await publicClient().from("honey_selections").select("month, title, note, items").eq("is_published", true).eq("month", `${today().slice(0, 8)}01`).maybeSingle();
  return data as Selection | null;
}
