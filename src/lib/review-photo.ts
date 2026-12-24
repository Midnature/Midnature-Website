import "server-only";
import { randomUUID } from "node:crypto";
import { serviceClient } from "@/lib/supabase/service";

/* A customer's photo is checked by what is in it, not by its name, and anything written inside it (place, camera) is
   taken out before it is kept. The browser always sends a JPEG. */
export function cleanJpeg(b: Buffer): Buffer | null {
  if (b.length < 100 || b.length > 800 * 1024 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep = [b.subarray(0, 2)];
  let i = 2, seen = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const kind = b[i + 1], size = b.readUInt16BE(i + 2);
    if (size < 2 || i + 2 + size > b.length) return null;
    if (kind >= 0xc0 && kind <= 0xc2) { const h = b.readUInt16BE(i + 5), w = b.readUInt16BE(i + 7); if (!h || !w || h > 2000 || w > 2000) return null; seen = true; }
    if (!((kind >= 0xe1 && kind <= 0xef) || kind === 0xfe)) keep.push(b.subarray(i, i + 2 + size)); // notes and camera details are left out
    i += 2 + size;
    if (kind === 0xda) { const end = b.lastIndexOf(Buffer.from([0xff, 0xd9])); if (!seen || end < i) return null; keep.push(b.subarray(i, end + 2)); return Buffer.concat(keep); }
  }
  return null;
}
export async function savePhoto(b: Buffer): Promise<{ url: string; path: string } | null> {
  const store = serviceClient().storage.from("review-images"), path = `${new Date().getFullYear()}/${randomUUID()}.jpg`;
  const { error } = await store.upload(path, b, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) { console.error("Review photo not saved", error.message); return null; }
  return { path, url: store.getPublicUrl(path).data.publicUrl };
}
export const dropPhoto = (path: string) => serviceClient().storage.from("review-images").remove([path]);
