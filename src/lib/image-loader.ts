/* Pictures are already saved in the sizes we need, so nothing has to be resized while people wait and no paid
   image service is involved. The site's own pictures come in three widths, uploaded ones in two. */
export default function imageLoader({ src, width }: { src: string; width: number }) {
  const own = src.match(/^\/images\/([\w-]+)\.jpg$/);
  if (own) return `/images/w${width <= 480 ? 480 : width <= 960 ? 960 : 1600}/${own[1]}.webp`;
  if (width <= 480 && src.endsWith("-l.webp")) return src.replace(/-l\.webp$/, "-s.webp");
  return src;
}
