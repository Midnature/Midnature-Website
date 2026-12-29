import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "@/components/link";
import { Page, Title } from "@/components/page";

export const metadata: Metadata = pageMeta({ title: "Privacy Policy", description: "What MIDNATURE collects when you shop with us, why we need it, who helps us handle it, and the choices you have.", path: "/privacy" });
export default function Privacy() {
  return (
    <Page narrow><Title>Privacy policy</Title><div className="prose-x">
      <p>This page explains what we collect when you use the MIDNATURE website, and what we do with it.</p>
      <h2>What we collect</h2><ul><li>Your name, email, phone number and delivery address when you order or save an address.</li><li>What you bought, what you paid, and any refunds.</li><li>Your email and a protected password if you make an account.</li><li>What you write to us, and reviews you choose to post, with the name, city and photo you add.</li><li>Your email if you join our list. Your email, and phone number if you give it, when you ask to be told about a product.</li><li>Your network address, kept briefly to stop spam and repeated guessing.</li></ul>
      <h2>Payments</h2><p>Online payments are handled by Razorpay. Your card, UPI and bank details go to them, never to us. We receive a payment reference and whether it succeeded.</p>
      <h2>Chat</h2><p>The chat on this site is answered by an automated assistant that runs on our own website. It isn&apos;t a person, and what you write isn&apos;t sent to any AI company. We keep chats so our team can help you and improve the answers. You can ask for a person at any time. Please don&apos;t share card or bank details in chat.</p>
      <h2>Why we use it</h2><p>To deliver your orders, answer you, keep the tax and business records the law asks for, and send news you signed up for. We don&apos;t sell your information.</p>
      <h2>Who else sees it</h2><p>Companies that help us run the shop see only what they need: Razorpay for payments, our courier for delivery, and the services that send our email and host this website (Cloudflare) and its database (Supabase).</p>
      <h2>Cookies and storage</h2><p>We use a cookie to keep you signed in, and your browser&apos;s storage to remember your cart, the details you type at checkout until you close the tab, the number of your last order, and that you closed a welcome offer. We don&apos;t use advertising trackers.</p>
      <h2>How long we keep it</h2><p>Order and invoice records are kept for as long as tax law requires. Other information is kept while you have an account or until you ask us to remove it.</p>
      <h2>Your choices</h2><p>You can change your details and addresses in <Link href="/account">your account</Link>. To get a copy, correct something, delete your account, leave our list or raise a complaint, <Link href="/contact?subject=Privacy">contact us</Link>.</p>
    </div></Page>
  );
}
