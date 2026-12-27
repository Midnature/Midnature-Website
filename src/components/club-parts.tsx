import { Cake, CalendarHeart, IdCard, PackageOpen, Percent, Sprout, Truck, type LucideIcon } from "lucide-react";
import type { ClubTerms } from "@/lib/club";

export const HEADLINE = "A SWEETER WAY TO STAY CONNECTED WITH NATURE.";
export const SUBHEAD = "Join the MIDNATURE Harvest Club and enjoy exclusive honey privileges, special rewards and a little more sweetness throughout the year.";

export const privileges = (c: ClubTerms): { icon: LucideIcon; t: string; d: string; key: boolean }[] => [
  { icon: Percent, t: `${c.percent_off}% off our honey`, d: "Taken off by itself at checkout. If a jar or pair already has an offer, you get whichever price is lower.", key: true },
  { icon: Truck, t: "Cash on delivery", d: "Pay when your parcel arrives. Only active members can.", key: true },
  { icon: PackageOpen, t: "Bundles and offers for members", d: "Packs and codes that only members can use.", key: false },
  { icon: Sprout, t: "First pick of new honey", d: "New collections open to members before they reach the shop.", key: true },
  ...(c.birthday_percent > c.percent_off ? [{ icon: Cake, t: "A birthday-month treat", d: `${c.birthday_percent}% off one order in the month you were born, in place of the usual ${c.percent_off}%.`, key: true }] : []),
  { icon: CalendarHeart, t: "Monthly honey selection", d: "A combination chosen for each month, and a honey box you can plan your own way.", key: false },
  { icon: IdCard, t: "Your own membership card", d: "A digital card with a member ID that belongs to nobody else.", key: false },
];
