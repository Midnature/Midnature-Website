import "server-only";
import { PREVIEW_MESSAGE } from "@/lib/preview-message";
import { serviceClient } from "@/lib/supabase/service";

/* Two locks, both shut unless someone opens them on purpose:
   1. ORDERING_ENABLED=true in Cloudflare, for each deployment on its own, so a test address stays shut when the shop opens.
   2. private.ordering in the database, which no key or sign-in can change. It also refuses the order row itself.
   Nothing the browser sends is looked at. */
export const orderingAllowedHere = () => process.env.ORDERING_ENABLED === "true";

export async function orderingOpen() {
  if (!orderingAllowedHere()) return false;
  const { data, error } = await serviceClient().rpc("ordering_open");
  if (error) console.error("Ordering lock not read, so it stays shut", error.message);
  return data === true;
}

export const orderingClosed = () => Response.json({ error: PREVIEW_MESSAGE, code: "ordering_closed" }, { status: 403, headers: { "cache-control": "private, no-store" } });
