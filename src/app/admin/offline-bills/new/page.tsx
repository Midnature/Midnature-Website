import { OfflineForm } from "@/components/admin/offline-form";
import { PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { must } from "@/lib/must";
import type { OfflineBill } from "@/lib/offline";

export const metadata = { title: "New offline bill" };
export default async function NewBill({ searchParams }: { searchParams: Promise<{ correct?: string; like?: string }> }) {
  const s = await searchParams, from = [s.correct, s.like].find((x) => x && /^[0-9a-f-]{36}$/.test(x));
  const { supabase: db } = await requireAdmin();
  const [products, b, old] = await Promise.all([
    db.from("products").select("name, hsn_code, gst_rate, product_variants(id, label, price_paise, is_active)").is("archived_at", null).order("name").then(must),
    db.from("business_settings").select("gstin, state_code, default_gst_rate, prices_include_gst, gst_enabled").single().then(must),
    from ? db.from("offline_bills").select("*").eq("id", from).maybeSingle().then((r) => r.data as OfflineBill | null) : null,
  ]);
  const packs = products.flatMap((p) => p.product_variants.filter((v) => v.is_active).map((v) => ({ id: v.id as string, name: p.name as string, label: v.label as string, price: v.price_paise as number, hsn: (p.hsn_code ?? "") as string, rate: (p.gst_rate ?? b.default_gst_rate ?? 0) as number })));
  const correcting = s.correct && old?.status === "issued" ? old : null;
  return (
    <><PageHead title={correcting ? `Correct ${correcting.number}` : "New offline bill"} back={{ href: "/admin/offline-bills", label: "Offline bills" }} />
      {correcting && <p className="mb-6 max-w-3xl rounded-lg bg-warn-wash p-4 text-sm text-warn">An issued bill can&apos;t be edited. Saving makes a new bill with the next number and marks {correcting.number} as cancelled.</p>}
      <OfflineForm packs={packs} canGst={!!(b.gstin && b.state_code)} home={b.state_code} included={b.prices_include_gst} gstOn={b.gst_enabled} old={old} replaces={correcting?.id ?? null} /></>
  );
}
