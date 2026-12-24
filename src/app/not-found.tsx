import Link from "@/components/link";
export default function NotFound() {
  return <main className="mx-auto max-w-md flex-1 px-4 py-24 text-center"><h1 className="text-2xl font-semibold">We can&apos;t find that page</h1><p className="mt-2 text-muted">It may have moved, or the product may no longer be sold.</p><Link href="/shop" className="btn-main mt-6">Go to the shop</Link></main>;
}
