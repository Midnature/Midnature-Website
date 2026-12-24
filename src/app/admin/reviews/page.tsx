import Image from "next/image";
import { setReview } from "../actions";
import Link from "@/components/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Reviews" };
type R = { id: string; display_name: string; location: string | null; image_url: string | null; order: { id: string; order_number: string } | null; rating: number; body: string; status: string; created_at: string; product: { name: string } };
const TABS = [["", "All"], ["pending", "Waiting"], ["approved", "Shown"], ["rejected", "Hidden"], ["spam", "Spam"]] as const;
export default async function Reviews({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const { supabase: db } = await requireAdmin();
  const all = must(await db.rpc("admin_reviews")) as R[];
  const list = all.filter((r) => (status ? r.status === status : r.status !== "spam")).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return <><PageHead title="Reviews" /><p className="mb-4 max-w-2xl text-sm text-muted">Only customers whose order was delivered can write one. Turn down reviews that are abusive or off the subject, not ones that are just unhappy.</p><nav aria-label="Show" className="mb-4 flex flex-wrap gap-2 text-sm">{TABS.map(([k, n]) => <Link key={k} href={k ? `?status=${k}` : "/admin/reviews"} aria-current={status === k ? "page" : undefined} className="rounded-full border border-line bg-white px-4 py-1.5 aria-[current]:border-brand aria-[current]:bg-brand aria-[current]:text-white">{n}{k && ` (${all.filter((r) => r.status === k).length})`}</Link>)}</nav><div className="panel">{list.length ? <ul className="divide-y divide-line">{list.map((r) => <li key={r.id} className="p-4"><p className="font-medium">{r.rating} out of 5 for {r.product.name} <Badge value={r.status} /></p><div className="mt-1 flex items-start gap-4"><p className="max-w-prose min-w-0 flex-1 break-words whitespace-pre-line">{r.body}</p>{r.image_url && <a href={r.image_url} target="_blank" rel="noreferrer" className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-sand"><Image src={r.image_url} alt={`Photo from ${r.display_name}`} fill sizes="80px" className="object-cover" /></a>}</div><p className="mt-1 text-sm text-muted">{r.display_name}{r.location && `, ${r.location}`}, {date(r.created_at)}{r.order && <>, order <Link className="link" href={`/admin/orders/${r.order.id}`}>{r.order.order_number}</Link></>}</p><ActionForm action={setReview} className="mt-2 flex flex-wrap gap-4 text-sm"><input type="hidden" name="id" value={r.id} />{r.status !== "approved" && <Submit className="link" name="do" value="approved">Approve</Submit>}{r.status !== "rejected" && <Submit className="link" name="do" value="rejected">Hide</Submit>}{r.status !== "spam" && <Submit className="link" name="do" value="spam">Spam</Submit>}<Submit className="link text-bad" name="do" value="delete">Delete</Submit></ActionForm></li>)}</ul> : <Empty>{status ? "None here." : "No reviews yet."}</Empty>}</div></>;
}
