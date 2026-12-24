import { setReview } from "../actions";
import { ActionForm, Submit } from "@/components/form";
import { Badge, Empty, PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { date } from "@/lib/format";
import { must } from "@/lib/must";

export const metadata = { title: "Reviews" };
type R = { id: string; display_name: string; rating: number; body: string; status: string; created_at: string; product: { name: string } };
export default async function Reviews() {
  const { supabase: db } = await requireAdmin();
  const list = (must(await db.from("reviews").select("id, display_name, rating, body, status, created_at, product:products(name)").order("created_at", { ascending: false }).limit(300)) as unknown as R[]).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return <><PageHead title="Reviews" /><p className="mb-4 max-w-2xl text-sm text-muted">Only customers whose order was delivered can write one. Turn down reviews that are abusive or off the subject, not ones that are just unhappy.</p><div className="panel">{list.length ? <ul className="divide-y divide-line">{list.map((r) => <li key={r.id} className="p-4"><p className="font-medium">{r.rating} out of 5 for {r.product.name} <Badge value={r.status} /></p><p className="mt-1 max-w-prose">{r.body}</p><p className="mt-1 text-sm text-muted">{r.display_name}, {date(r.created_at)}</p><ActionForm action={setReview} className="mt-2 flex gap-4 text-sm"><input type="hidden" name="id" value={r.id} />{r.status !== "approved" && <Submit className="link" name="do" value="approved">Approve</Submit>}{r.status !== "rejected" && <Submit className="link" name="do" value="rejected">Hide</Submit>}<Submit className="link text-bad" name="do" value="delete">Delete</Submit></ActionForm></li>)}</ul> : <Empty>No reviews yet.</Empty>}</div></>;
}
