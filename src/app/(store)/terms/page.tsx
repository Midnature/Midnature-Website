import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "@/components/link";
import { Page, Title } from "@/components/page";

export const metadata: Metadata = pageMeta({ title: "Terms & Conditions", description: "The terms for buying honey and other foods from MIDNATURE: orders, prices, payment, delivery and memberships.", path: "/terms" });
export default function Terms() {
  return (
    <Page narrow><Title>Terms and conditions</Title><div className="prose-x">
      <p>These terms apply when you use this website or buy from MIDNATURE.</p>
      <h2>Prices and orders</h2><p>Prices are in Indian rupees. The total, with delivery and any tax, is shown before you pay. An order is confirmed when we receive your payment, or when a cash on delivery order is accepted. If we can&apos;t supply something you&apos;ve paid for, we&apos;ll refund it.</p>
      <h2>Offers and codes</h2><p>Codes have their own conditions, such as a minimum order or an end date, and only one can be used on an order. We may withdraw an offer at any time, but not from an order already placed.</p>
      <h2>Harvest Club</h2><p>Membership lasts for the period shown when you join, starts once your payment is confirmed, and is for one person. You pay once: it never renews or charges you by itself. The member price can&apos;t be added to a code or another offer; you get whichever is lower. A planned honey box is not an order until you buy it. To ask about ending a membership early, <Link href="/contact">write to us</Link>.</p>
      <h2>Our products</h2><p>Honey varies naturally in colour, taste and texture from harvest to harvest. Honey must not be given to babies under 12 months. Check the label if you have an allergy. Nothing on this site is medical advice.</p>
      <h2>Delivery, returns and refunds</h2><p>See <Link href="/shipping-returns">shipping and returns</Link>.</p>
      <h2>Reviews</h2><p>Only buyers can post reviews. We check them before they appear and may decline anything abusive, unlawful or unrelated to the product.</p>
      <h2>Your account</h2><p>Keep your password private, and tell us if you think someone else has used your account.</p>
      <h2>Law</h2><p>These terms are governed by the laws of India. Nothing here takes away rights you have under consumer law.</p>
      <p>Questions? <Link href="/contact">Contact us.</Link></p>
    </div></Page>
  );
}
