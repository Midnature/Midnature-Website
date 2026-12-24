import { z } from "zod";
import { getUser } from "@/lib/auth";
import { itemsSchema, quote } from "@/lib/checkout";
import { withinLimit } from "@/lib/server-utils";

const body = z.object({ items: itemsSchema, coupon: z.string().max(40).nullish(), email: z.string().max(200).nullish(), phone: z.string().max(20).nullish(), state: z.string().max(2).nullish() });

/** Prices the cart on the server. The browser only ever sends sizes and quantities. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "The cart couldn't be read" }, { status: 400 });
  const { items, coupon, email, phone, state } = parsed.data;
  try {
    // Trying codes is limited, so nobody can guess their way to one.
    if (coupon && !(await withinLimit("coupon", 40, 600))) return Response.json({ error: "Too many tries. Wait a few minutes and try the code again." }, { status: 429 });
    const user = coupon ? await getUser() : null;
    return Response.json(await quote(items, coupon ?? null, { user: user?.id, email: email ?? undefined, phone: phone ?? undefined, state: state ?? undefined }));
  } catch (e) {
    console.error("Cart pricing failed", e);
    return Response.json({ error: "We can't load prices right now. Try again shortly." }, { status: 503 });
  }
}
