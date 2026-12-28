"use client";
type Success = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Options = { key: string; order_id: string; amount: number; name: string; email: string; phone: string };

function loadScript() {
  return new Promise<void>((resolve, reject) => {
    if ("Razorpay" in window) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error("The payment window couldn't load. Check your connection and try again.")); };
    document.head.append(s);
  });
}

/** Opens Razorpay. Resolves true once our server has checked the payment, false if the customer closed the window. */
export async function pay(o: Options): Promise<boolean> {
  await loadScript();
  return new Promise((resolve) => {
    const Razorpay = (window as unknown as { Razorpay: new (o: object) => { open(): void } }).Razorpay;
    new Razorpay({
      key: o.key, order_id: o.order_id, amount: o.amount, currency: "INR", name: "MIDNATURE", image: `${location.origin}/logo.png`,
      prefill: { name: o.name, email: o.email, contact: "+91" + o.phone },
      theme: { color: "#24382B" },
      handler: async (r: Success) => {
        await fetch("/api/razorpay/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) }).catch(() => {});
        resolve(true); // the order page then shows whatever the server recorded
      },
      modal: { ondismiss: () => resolve(false) },
    }).open();
  });
}
