"use client";
import NextLink from "next/link";
import type { ComponentProps } from "react";
import { Going } from "@/components/going";

/** Next.js normally asks the server about every linked page in advance. Our pages are drawn when opened, so those
    requests brought nothing back and still used Cloudflare's free processing time. */
export default function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props}>{children}<Going /></NextLink>;
}
