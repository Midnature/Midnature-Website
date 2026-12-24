import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { TrackForm } from "@/components/track-form";

export const metadata: Metadata = { title: "Track your order", description: "See where your MIDNATURE order is.", alternates: { canonical: "/track" } };
export default function Track() {
  return <AuthCard title="Track your order" wide><TrackForm /></AuthCard>;
}
