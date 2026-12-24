import { after } from "next/server";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";
import { whenHuman } from "@/lib/support/hours";
import { findSession, say, startSession } from "@/lib/support/session";

const body = z.object({ name: z.string().trim().min(2, "Enter your name").max(120), email: z.email("Enter a valid email address").max(200), phone: z.string().trim().max(20).nullish(), message: z.string().trim().min(5, "Tell us a little about what you need").max(2000) });

export async function POST(request: Request) {
  const d = body.safeParse(await request.json().catch(() => null));
  if (!d.success) return Response.json({ error: d.error.issues[0].message }, { status: 400 });
  if (!(await withinLimit("handoff", 5, 3600))) return Response.json({ error: "You've sent several requests already. We have them, and we'll reply." }, { status: 429 });
  const db = serviceClient();
  const { data: a } = await db.from("chat_settings").select("human_enabled, hours, reply_note").single();
  if (!a?.human_enabled) return Response.json({ error: "Please use the contact page to reach us." }, { status: 503 });
  const s = (await findSession()) ?? (await startSession("/"));
  const { name, email, phone, message } = d.data;
  const { data: t, error } = await db.from("support_tickets").insert({ session_id: s.id, name, email: email.toLowerCase(), phone: phone || null, message }).select("number").single();
  if (error) throw new Error(error.message);
  await db.from("chat_sessions").update({ status: "waiting", name, email: email.toLowerCase(), phone: phone || null }).eq("id", s.id);
  await say(s.id, "customer", message, [], { topic: "Talk to a person" });
  await say(s.id, "system", `Your request ${t.number} is with our team, along with this chat. ${whenHuman(a.hours, a.reply_note).text} We'll reply here, and by email to ${email} if you've left.`);
  after(async () => {
    const { data: store } = await db.from("store_settings").select("support_email").single();
    if (store?.support_email) await sendEmail({ kind: "support-request", to: store.support_email, replyTo: email, subject: `${t.number}: ${name} needs help`, text: `${message}\n\nFrom ${name}, ${email}${phone ? `, ${phone}` : ""}\n\nOpen the chat: ${siteUrl()}/admin/support/${s.id}` });
  });
  return Response.json({ ok: true });
}
