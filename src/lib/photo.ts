/** Redraws a picture as a smaller JPEG in the browser. This also leaves out where and when it was taken. */
export async function smallPhoto(file: File, width = 1000): Promise<Blob> {
  const pic = await createImageBitmap(file).catch(() => { throw new Error("That picture couldn't be opened. Try a JPG or PNG."); });
  const scale = Math.min(1, width / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(pic.width * scale)); c.height = Math.max(1, Math.round(pic.height * scale));
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
  for (const quality of [0.82, 0.6]) {
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", quality));
    if (b && b.size < 700 * 1024) return b;
  }
  throw new Error("That picture is too detailed to send. Try another one.");
}
