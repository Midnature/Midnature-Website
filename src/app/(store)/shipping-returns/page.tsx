import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "@/components/link";
import { Page, Title } from "@/components/page";
import { getStore } from "@/lib/catalog";
import { rupees } from "@/lib/format";

export const metadata: Metadata = pageMeta({ title: "Shipping & Returns", description: "How MIDNATURE honey is delivered across India, what delivery costs, and what to do about a damaged, leaking or wrong jar, a cancellation or a refund.", path: "/shipping-returns" });
export default async function Shipping() {
  const { settings: s } = await getStore();
  const fee = s.shipping_fee_paise ? `Delivery costs ${rupees(s.shipping_fee_paise)} an order${s.free_shipping_over_paise ? `, and is free when your items come to ${rupees(s.free_shipping_over_paise)} or more` : ""}.` : "Delivery is free on every order.";
  return (
    <Page narrow><Title>Shipping and returns</Title><div className="prose-x">
      <h2>Delivery</h2><p>We deliver within India. {fee} The exact amount is always shown before you pay.</p>{s.dispatch_note && <p className="whitespace-pre-line">{s.dispatch_note}</p>}<p>You can <Link href="/track">track your order</Link> with its number and your phone number.</p>
      <h2>Changing or cancelling</h2><p>Need to cancel or correct an address? <Link href="/contact">Contact us</Link> as soon as you can. Once a parcel has been handed to the courier we can&apos;t change it.</p>
      <h2>Damaged, leaking or wrong items</h2><p>Glass travels a long way. If a jar arrives broken, leaking or isn&apos;t what you ordered, <Link href="/contact">send us your order number</Link> with photos of the jar and the box, and we&apos;ll put it right with a replacement or a refund.</p>
      <h2>Other returns</h2><p className="whitespace-pre-line">{s.returns_note || "Honey and ghee are food, so we can't take back jars that have been opened. If something else is wrong, tell us and we'll help."}</p>
      <h2>Refunds</h2><p>Approved refunds go back to the way you paid. For cash on delivery orders we&apos;ll ask for a UPI ID or bank account. Your bank decides how quickly it appears.</p>
      <h2>Crystallised honey</h2><p>Raw honey can turn grainy or solid. That&apos;s natural, not a fault. Stand the closed jar in warm water and it will loosen.</p>
    </div></Page>
  );
}
