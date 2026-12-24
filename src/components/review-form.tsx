"use client";
import { useRef, useState } from "react";
import { sendReview } from "@/app/(store)/actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { Stars5 } from "@/components/review-card";
import { smallPhoto } from "@/lib/photo";

export function ReviewForm({ order, product, name, pass }: { order: string; product: string; name: string; pass?: string | null }) {
  const [rating, setRating] = useState(0);
  const [pic, setPic] = useState<{ name?: string; view?: string; error?: string; busy?: boolean }>({});
  const photo = useRef<Blob | null>(null);
  const choose = async (f?: File) => {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setPic({ error: "Use a JPG, PNG or WebP picture" });
    if (f.size > 15 * 1048576) return setPic({ error: "That picture is over 15 MB" });
    setPic({ busy: true });
    try { photo.current = await smallPhoto(f); setPic({ name: f.name, view: URL.createObjectURL(photo.current) }); } catch (e) { photo.current = null; setPic({ error: (e as Error).message }); }
  };
  return (
    <ActionForm action={async (s, f) => { f.delete("pick"); if (photo.current) f.set("photo", photo.current, "photo.jpg"); return sendReview(s, f); }}>
      <input type="hidden" name="order_id" value={order} /><input type="hidden" name="product_id" value={product} />{pass && <input type="hidden" name="k" value={pass} />}
      <fieldset><legend className="mb-1 text-sm font-medium">Your rating of {name}</legend>
        <div className="flex">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="grid size-11 place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-gold"><input type="radio" name="rating" value={n} required className="sr-only" checked={rating === n} onChange={() => setRating(n)} /><span className="sr-only">{n} out of 5</span><Stars5 only={n <= rating} size={26} /></label>)}</div></fieldset>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name to show"><input className="field" name="display_name" required minLength={2} maxLength={60} autoComplete="name" /></Field><Field label="City (optional)"><input className="field" name="location" maxLength={60} autoComplete="address-level2" /></Field></div>
      <Field label="Your review"><textarea className="field" name="body" rows={3} required minLength={10} maxLength={1500} /></Field>
      <div className="text-sm"><div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture still in this browser */}
        {pic.view && <img src={pic.view} alt="The photo you chose" className="size-14 rounded-lg object-cover" />}
        <label className="btn-plain has-focus-visible:outline-2">{pic.busy ? "Getting it ready…" : pic.view ? "Change photo" : "Add a photo (optional)"}<input type="file" name="pick" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => choose(e.target.files?.[0])} /></label>
        {pic.view && <button type="button" className="link text-bad" onClick={() => { photo.current = null; setPic({}); }}>Remove</button>}</div>
        {pic.error && <p role="alert" className="mt-2 text-bad">{pic.error}</p>}</div>
      <Submit>Send review</Submit><p className="text-xs text-muted">We read every review before it appears.</p>
    </ActionForm>
  );
}
/** One form for each product in a delivered order that hasn't been reviewed yet. */
export function ReviewForms({ order, products, done, pass }: { order: string; products: [string, string][]; done: string[]; pass?: string | null }) {
  const left = products.filter(([id]) => !done.includes(id));
  if (!left.length) return <p className="text-sm text-muted">Thank you for your review.</p>;
  return <div className="space-y-3">{left.map(([id, name]) => <details key={id} className="rounded-xl border border-line bg-white" open={left.length === 1}><summary className="px-4 py-3 font-semibold">{name}</summary><div className="border-t border-line p-4"><ReviewForm order={order} product={id} name={name} pass={pass} /></div></details>)}</div>;
}
