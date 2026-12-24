import type { Metadata } from "next";
import { Page, Title } from "@/components/page";
import { CartView } from "@/components/cart-view";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };
export default function CartPage() {
  return <Page><Title>Your cart</Title><CartView /></Page>;
}
