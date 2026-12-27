import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const API = process.env.RAZORPAY_API_URL || "https://api.razorpay.com/v1";
export const razorpayReady = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

/** "test" keys move no real money. */
export const razorpayMode = () => (!razorpayReady() ? null : process.env.RAZORPAY_KEY_ID!.startsWith("rzp_live_") ? "live" : "test");

export class RazorpayError extends Error {
  /** true when Razorpay clearly said no; false when we can't tell what happened (timeout, 5xx) */
  constructor(message: string, readonly definite: boolean, /** "400 BAD_REQUEST_ERROR", to look up later */ readonly code = "") {
    super(message);
  }
}

async function call<T>(path: string, body?: object): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    throw new RazorpayError("Razorpay didn't respond", false);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = json?.error, code = [res.status, e?.code, e?.reason !== "NA" && e?.reason, e?.field && `field ${e.field}`].filter(Boolean).join(" ");
    console.error("Razorpay refused", path.split("/")[1], code, e?.description);
    throw new RazorpayError(e?.description ?? `Razorpay error ${res.status}`, res.status >= 400 && res.status < 500, code);
  }
  return json as T;
}

export type RazorpayPayment = { id: string; order_id: string; amount: number; currency: string; status: string; fee: number | null };
export type RazorpayRefund = { id: string; amount: number; status: "pending" | "processed" | "failed"; receipt: string | null; notes?: { refund_id?: string } };

export const createRazorpayOrder = (amount: number, receipt: string) =>
  call<{ id: string }>("/orders", { amount, currency: "INR", receipt });
export const getPayment = (id: string) => call<RazorpayPayment>(`/payments/${encodeURIComponent(id)}`);
export const capturePayment = (id: string, amount: number) =>
  call<RazorpayPayment>(`/payments/${encodeURIComponent(id)}/capture`, { amount, currency: "INR" });
export const createRefund = (payment: string, amount: number, refundId: string) =>
  call<RazorpayRefund>(`/payments/${encodeURIComponent(payment)}/refund`, { amount, receipt: refundId, notes: { refund_id: refundId } });
export const listRefunds = (payment: string) =>
  call<{ items: RazorpayRefund[] }>(`/payments/${encodeURIComponent(payment)}/refunds?count=100`);

export function signatureMatches(payload: string, signature: string | null | undefined, secret: string | undefined) {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
