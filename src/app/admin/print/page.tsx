import { PrintDesk } from "@/components/admin/print-desk";
import { PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { today } from "@/lib/format";

export const metadata = { title: "Printing centre" };
export default async function PrintCentre() {
  await requireAdmin();
  return <><PageHead title="Printing centre" /><p className="mb-6 max-w-2xl text-sm text-muted">Choose the dates, then what to print. For one order, open it from Orders. In the print window, pick A4 for documents, or your thermal printer with 80 mm paper for bills.</p><PrintDesk today={today()} /></>;
}
