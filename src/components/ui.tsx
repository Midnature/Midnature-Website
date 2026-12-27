import Link from "@/components/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";

const TONE: Record<string, string> = {
  confirmed: "bg-warn-wash text-warn", processing: "bg-warn-wash text-warn", shipped: "bg-gold-wash text-ink", out_for_delivery: "bg-gold-wash text-ink", packed: "bg-warn-wash text-warn", returned: "bg-bad-wash text-bad", waiting: "bg-bad-wash text-bad", open: "bg-warn-wash text-warn", in_progress: "bg-gold-wash text-ink", resolved: "bg-good-wash text-good", delivered: "bg-good-wash text-good", on_hold: "bg-bad-wash text-bad",
  cancelled: "bg-bad-wash text-bad", failed: "bg-bad-wash text-bad", paid: "bg-good-wash text-good", completed: "bg-good-wash text-good", active: "bg-good-wash text-good",
  unpaid: "bg-warn-wash text-warn", pending: "bg-warn-wash text-warn", new: "bg-warn-wash text-warn", out_of_stock: "bg-bad-wash text-bad", low: "bg-warn-wash text-warn", approved: "bg-good-wash text-good",
};
export const Badge = ({ value, children }: { value: string; children?: ReactNode }) => (
  <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[value] ?? "bg-wash text-muted"}`}>{children ?? label(value)}</span>
);

/** Where an email got to: accepted by the email service, then, if Resend tells us, whether it arrived. */
export const MailBadge = ({ mail: m }: { mail: { status: string; delivery: string | null } }) => {
  const [tone, words] = m.status === "failed" ? ["failed", "Not sent"] : m.status === "sending" ? ["pending", "Sending"] : m.delivery === "delivered" ? ["active", "Arrived"] : m.delivery === "delayed" ? ["pending", "Delayed"] : m.delivery === "complained" ? ["failed", "Marked as spam"] : m.delivery ? ["failed", "Didn't arrive"] : ["active", "Sent"];
  return <Badge value={tone}>{words}</Badge>;
};

export const PageHead = ({ title, children, back }: { title: string; children?: ReactNode; back?: { href: string; label: string } }) => (
  <div className="mb-6">
    {back && <Link href={back.href} className="link mb-2 inline-block text-sm text-muted">{back.label}</Link>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  </div>
);

export const Panel = ({ title, children, action, className, flush }: { title?: string; children: ReactNode; action?: ReactNode; className?: string; flush?: boolean }) => (
  <section className={`panel ${className ?? ""}`}>
    {title && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3"><h2 className="font-semibold">{title}</h2>{action}</div>}
    <div className={flush ? "overflow-x-auto" : "p-4"}>{children}</div>
  </section>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-10 text-center text-sm text-muted">{children}</p>;
