/** Asks the Worker whether a chat has changed (see chatNews in worker/index.ts). Null means "can't tell, load it". */
export async function newsMark(address: string): Promise<string | null> {
  try {
    const r = await fetch(address, { cache: "no-store" });
    return r.ok ? ((await r.json()).mark ?? null) : null;
  } catch { return null; }
}
