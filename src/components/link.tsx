"use client";
import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/** Next.js normally loads every page linked on screen in advance, dozens a visit. This waits until someone points
    at, touches or tabs to a link, which feels just as quick and saves Cloudflare's free daily requests. */
export default function Link({ onPointerEnter, onTouchStart, onFocus, ...props }: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return <NextLink prefetch={near ? null : false} {...props} onPointerEnter={(e) => { setNear(true); onPointerEnter?.(e); }} onTouchStart={(e) => { setNear(true); onTouchStart?.(e); }} onFocus={(e) => { setNear(true); onFocus?.(e); }} />;
}
