"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the page's own data a few times while a payment is being confirmed, then stops. */
export function AskAgain() {
  const router = useRouter();
  useEffect(() => { let n = 0; const t = setInterval(() => { if (++n > 12) clearInterval(t); else router.refresh(); }, 5000); return () => clearInterval(t); }, [router]);
  return null;
}
