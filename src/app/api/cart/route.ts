import { z } from "zod";
import { getUser } from "@/lib/auth";
import { itemsSchema, quote } from "@/lib/checkout";
import { withinLimit } from "@/lib/server-utils";
import { suggest } from "@/lib/suggest";

const body = z.object({ items: itemsSchema, coupon: z.string().max(40).nullish(), email: z.string().max(200).nullish(), phone: z.string().max(20).nullish(), state: z.string().max(2).nullish(), suggest: z.boolean().optional() });

/** Prices the cart on the server. The browser only ever sends sizes and quantities. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "The cart couldn't be read" }, { status: 400 });
  const { items, coupon, email, phone, state } = parsed.data;
  try {
    // Trying codes is limited, so nobody can guess their way to one.
    if (coupon && !(await withinLimit("coupon", 40, 600))) return Response.json({ error: "Too many tries. Wait a few minutes and try the code again." }, { status: 429 });
    const user = coupon || /(^|; )sb-[^=]*auth-token/.test(request.headers.get("cookie") ?? "") ? await getUser() : null; // members have their own prices
    const [priced, suggestions] = await Promise.all([
      quote(items, coupon ?? null, { user: user?.id, email: email ?? undefined, phone: phone ?? undefined, state: state ?? undefined }),
      parsed.data.suggest && items.length ? suggest(items.map((i) => i.variant_id)).catch(() => []) : undefined,
    ]);
    return Response.json({ ...priced, suggestions });
  } catch (e) {
    console.error("Cart pricing failed", e);
    return Response.json({ error: "We can't load prices right now. Try again shortly." }, { status: 503 });
  }
}
