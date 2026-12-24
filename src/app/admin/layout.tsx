import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/nav";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s | MIDNATURE admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_attention");
  return (
    <div className="flex-1 bg-cream lg:grid lg:grid-cols-[15rem_1fr]">
      <AdminNav email={user.email ?? ""} badges={{ "/admin/orders": (data?.to_ship ?? 0) + (data?.on_hold ?? 0), "/admin/inventory": data?.low_stock ?? 0, "/admin/support": data?.support ?? 0, "/admin/enquiries": data?.enquiries ?? 0, "/admin/reviews": data?.reviews ?? 0 }} />
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-8">{children}</main>
    </div>
  );
}
