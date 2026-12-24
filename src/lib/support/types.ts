export type ProductCard = { slug: string; name: string; image: string | null; note: string | null; soon: boolean; sizes: { variant_id: string; label: string; price: number; mrp: number; available: number }[] };
export type OrderCard = {
  number: string; placed: string; items: string[]; total: number; payment: string; stage: string; stage_label: string; courier: string | null; tracking: string | null; url: string | null; expected: string | null;
  updates: { label: string; note: string | null; at: string }[];
};
export type Card =
  | { type: "products"; items: ProductCard[] }
  | { type: "add"; variant_id: string; name: string; label: string; quantity: number; price: number; image: string | null }
  | { type: "coupon"; code: string; text: string }
  | { type: "track" }
  | { type: "code" }
  | { type: "order"; order: OrderCard }
  | { type: "handoff"; reason?: string }
  | { type: "replies"; items: string[] }
  | { type: "links"; items: { href: string; label: string }[] };
export type ChatMessage = { id: number; role: "customer" | "assistant" | "agent" | "system"; body: string; cards: Card[]; helpful: boolean | null; created_at: string };
export type ChatState = { status: "bot" | "waiting" | "human" | "resolved"; messages: ChatMessage[]; signedIn: boolean; contact: { name: string | null; email: string | null; phone: string | null }; human: boolean; ticket: { number: string; status: string } | null };
