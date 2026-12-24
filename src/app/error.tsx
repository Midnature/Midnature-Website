"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="mx-auto max-w-md flex-1 px-4 py-24 text-center"><h1 className="text-2xl font-semibold">This page didn&apos;t load</h1><p className="mt-2 text-muted">Something went wrong on our side.</p><button className="btn-main mt-6" onClick={reset}>Try again</button></main>;
}
