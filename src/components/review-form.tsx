"use client";
import { useId, useRef, useState } from "react";
import { sendReview } from "@/app/(store)/actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { Stars5 } from "@/components/review-card";
import type { FormState } from "@/lib/server-utils";
import { smallPhoto } from "@/lib/photo";

export function ReviewForm({ order, product, name, pass }: { order: string; product: string; name: string; pass?: string | null }) {
  const [rating, setRating] = useState(0), hint = useId(), on = rating > 0;
  const [words, setWords] = useState({ display_name: "", location: "", body: "" }), [sent, setSent] = useState("");
  const typed = (k: keyof typeof words) => ({ name: k, value: words[k], onChange: (e: { target: { value: string } }) => setWords((w) => ({ ...w, [k]: e.target.value })) }); // kept if the server says no
  const [pic, setPic] = useState<{ name?: string; view?: string; error?: string; busy?: boolean }>({});
  const photo = useRef<Blob | null>(null);
  const choose = async (f?: File) => {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setPic({ error: "Use a JPG, PNG or WebP picture" });
    if (f.size > 15 * 1048576) return setPic({ error: "That picture is over 15 MB" });
    setPic({ busy: true });
    try { photo.current = await smallPhoto(f); setPic({ name: f.name, view: URL.createObjectURL(photo.current) }); } catch (e) { photo.current = null; setPic({ error: (e as Error).message }); }
  };
  if (sent) return <p role="status" className="rounded-xl bg-good-wash p-4 text-good">{sent}</p>;
  return (
    <ActionForm action={async (s, f) => { f.delete("pick"); if (photo.current) f.set("photo", photo.current, "photo.jpg"); const r: FormState = await sendReview(s, f).catch(() => ({ error: "That didn't go through. Check your connection and try again." })); if (r?.ok) setSent(r.ok); return r; }}>
      <input type="hidden" name="order_id" value={order} /><input type="hidden" name="product_id" value={product} />{pass && <input type="hidden" name="k" value={pass} />}
      <fieldset aria-describedby={hint}><legend className="mb-1 text-sm font-medium">Your rating of {name}</legend>
        <div className="flex flex-wrap items-center"><div className="flex">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-gold"><input type="radio" name="rating" value={n} className="sr-only" checked={rating === n} onChange={() => setRating(n)} /><span className="sr-only">{n} out of 5</span><Stars5 only={n <= rating} size={26} /></label>)}</div>
          {on && <button type="button" className="link ml-3 text-sm" onClick={() => setRating(0)}>Clear stars</button>}</div>
        <p id={hint} className="text-sm text-muted">{on ? "Now add your name and a few words." : "Tap a star to start. Skip it if you'd rather not."}</p></fieldset>
      {/* Asleep until there are stars. What was typed is kept if they are cleared. */}
      <fieldset disabled={!on} className="space-y-4 transition-opacity disabled:opacity-50"><legend className="sr-only">Your review of {name}</legend>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={on ? "Name to show (needed)" : "Name to show"}><input className="field" {...typed("display_name")} required={on} minLength={2} maxLength={60} autoComplete="name" /></Field><Field label="City (optional)"><input className="field" {...typed("location")} maxLength={60} autoComplete="address-level2" /></Field></div>
      <Field label={on ? "Your review (needed)" : "Your review"}><textarea className="field" {...typed("body")} rows={3} required={on} minLength={10} maxLength={1500} /></Field>
      <div className="text-sm"><div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture still in this browser */}
        {pic.view && <img src={pic.view} alt="The photo you chose" className="size-14 rounded-lg object-cover" />}
        <label className={`btn-plain has-focus-visible:outline-2 ${on ? "" : "pointer-events-none"}`}>{pic.busy ? "Getting it ready…" : pic.view ? "Change photo" : "Add one photo (optional)"}<input type="file" name="pick" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => choose(e.target.files?.[0])} /></label>
        {pic.view && <button type="button" className="link text-bad" onClick={() => { photo.current = null; setPic({}); }}>Remove</button>}</div>
        {pic.error && <p role="alert" className="mt-2 text-bad">{pic.error}</p>}</div>
      <Submit>Send review</Submit></fieldset><p className="text-xs text-muted">We read every review before it appears.</p>
    </ActionForm>
  );
}
/** One form for each product in the order that hasn't been reviewed yet. */
export function ReviewForms({ order, products, done, pass }: { order: string; products: [string, string][]; done: string[]; pass?: string | null }) {
  const left = products.filter(([id]) => !done.includes(id));
  if (!left.length) return <p className="text-sm text-muted">Thank you for your review.</p>;
  return <div className="space-y-3">{left.map(([id, name]) => <details key={id} className="rounded-xl border border-line bg-white" open={left.length === 1}><summary className="px-4 py-3 font-semibold">{name}</summary><div className="border-t border-line p-4"><ReviewForm order={order} product={id} name={name} pass={pass} /></div></details>)}</div>;
}
