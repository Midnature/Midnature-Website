import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AuthCard } from "@/components/auth-card";
import { TrackForm } from "@/components/track-form";

export const metadata: Metadata = pageMeta({ title: "Track Your Order", description: "See where your MIDNATURE honey order is, using your order number and phone number.", path: "/track" });
export default function Track() {
  return <AuthCard title="Track your order" wide><TrackForm /></AuthCard>;
}
