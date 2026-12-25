"use client";
/** Opens the chat from anywhere on a page. */
export const AskMihi = ({ className = "pill-green mt-6" }: { className?: string }) => <button className={className} onClick={() => window.dispatchEvent(new Event("mn-chat"))}>Ask MIHI</button>;
