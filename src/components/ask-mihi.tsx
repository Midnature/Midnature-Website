"use client";
/** Opens the chat from anywhere on a page. */
export const AskMihi = () => <button className="pill-green mt-6" onClick={() => window.dispatchEvent(new Event("mn-chat"))}>Ask MIHI</button>;
