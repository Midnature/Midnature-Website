import Image from "next/image";
import { editReview, setReview } from "../actions";
import Link from "@/components/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { Stars5 } from "@/components/review-card";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Reviews" };
type R = { id: string; display_name: string; location: string | null; image_url: string | null; order: { id: string; order_number: string; customer: string | null; status: string } | null; rating: number; body: string; status: string; created_at: string; product: { id: string; name: string } };
const TABS = [["", "All"], ["pending", "Waiting"], ["approved", "Shown"], ["rejected", "Rejected"], ["spam", "Spam"]] as const;
const NAMES: Record<string, string> = { pending: "Waiting", approved: "Shown", rejected: "Rejected", spam: "Spam" };
type Q = { status?: string; product?: string; rating?: string };
export default async function Reviews({ searchParams }: { searchParams: Promise<Q> }) {
  const { status = "", product = "", rating = "" } = await searchParams;
  const { supabase: db } = await requireAdmin();
  const all = must(await db.rpc("admin_reviews")) as R[];
  const about = all.filter((r) => (!product || r.product.id === product) && (!rating || r.rating === Number(rating)));
  const list = about.filter((r) => (status ? r.status === status : r.status !== "spam")).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  const products = [...new Map(all.map((r) => [r.product.id, r.product.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const link = (k: string) => { const q = new URLSearchParams(Object.entries({ status: k, product, rating }).filter(([, v]) => v)).toString(); return q ? `?${q}` : "/admin/reviews"; };
  return (
    <>
      <PageHead title="Reviews" />
      <p className="mb-4 max-w-2xl text-sm text-muted">Only customers with a confirmed order can write one, before or after it arrives. Nothing shows in the shop until you approve it. Turn down reviews that are abusive or off the subject, not ones that are just unhappy.</p>
      <nav aria-label="Show" className="mb-4 flex flex-wrap gap-2 text-sm">{TABS.map(([k, n]) => <Link key={k} href={link(k)} aria-current={status === k ? "page" : undefined} className="rounded-full border border-line bg-white px-4 py-1.5 aria-[current]:border-brand aria-[current]:bg-brand aria-[current]:text-white">{n}{k && ` (${about.filter((r) => r.status === k).length})`}</Link>)}</nav>
      <form className="panel mb-4 grid gap-3 p-4 sm:grid-cols-[2fr_1fr_auto_auto]">{status && <input type="hidden" name="status" value={status} />}
        <select className="field" name="product" defaultValue={product} aria-label="Product"><option value="">Every product</option>{products.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <select className="field" name="rating" defaultValue={rating} aria-label="Stars"><option value="">Any stars</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}</select>
        <button className="btn-main">Filter</button>{(product || rating) && <Link className="btn-plain" href={status ? `?status=${status}` : "/admin/reviews"}>Clear</Link>}</form>
      <div className="panel">{list.length ? <ul className="divide-y divide-line">{list.map((r) => (
        <li key={r.id} className="p-4">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium"><Stars5 rating={r.rating} />{r.product.name}<Badge value={r.status}>{NAMES[r.status]}</Badge></p>
          <div className="mt-2 flex items-start gap-4"><p className="max-w-prose min-w-0 flex-1 break-words whitespace-pre-line">{r.body}</p>{r.image_url && <a href={r.image_url} target="_blank" rel="noreferrer" className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-sand"><Image src={r.image_url} alt={`Photo from ${r.display_name}`} fill sizes="80px" className="object-cover" /></a>}</div>
          <p className="mt-1 text-sm text-muted">{r.display_name}{r.location && `, ${r.location}`}, {date(r.created_at)}{r.order && <>. Bought by {r.order.customer ?? "a customer"}, order <Link className="link" href={`/admin/orders/${r.order.id}`}>{r.order.order_number}</Link> <Badge value={r.order.status} /></>}</p>
          <ActionForm action={setReview} className="mt-2 flex flex-wrap gap-4 text-sm"><input type="hidden" name="id" value={r.id} />{r.status !== "approved" && <Submit className="link" name="do" value="approved">Approve</Submit>}{r.status !== "rejected" && <Submit className="link" name="do" value="rejected">Reject</Submit>}{r.status !== "spam" && <Submit className="link" name="do" value="spam">Spam</Submit>}</ActionForm>
          <div className="mt-2 flex flex-wrap items-start gap-4 text-sm">
            <details className="min-w-0 open:w-full"><summary className="link">Edit</summary>
              <ActionForm action={editReview} className="mt-3 max-w-2xl space-y-4"><input type="hidden" name="id" value={r.id} />
                <p className="text-muted">For slips and private details only, so it stays what the customer said. The stars can&apos;t be changed, and the activity log keeps the original.</p>
                <div className="grid gap-4 sm:grid-cols-2"><Field label="Name shown"><input className="field" name="display_name" defaultValue={r.display_name} required minLength={2} maxLength={60} /></Field><Field label="City"><input className="field" name="location" defaultValue={r.location ?? ""} maxLength={60} /></Field></div>
                <Field label="Review"><textarea className="field" name="body" rows={4} defaultValue={r.body} required minLength={10} maxLength={1500} /></Field>
                {r.image_url && <label className="flex items-center gap-2"><input type="checkbox" name="drop_photo" />Remove the photo</label>}
                <Submit>Save</Submit></ActionForm></details>
            <ActionForm action={setReview} confirm="Delete this review for good?" className=""><input type="hidden" name="id" value={r.id} /><Submit className="link text-bad" name="do" value="delete">Delete</Submit></ActionForm>
          </div>
        </li>))}</ul> : <Empty>{all.length ? "None match." : "No reviews yet."}</Empty>}</div>
    </>
  );
}
