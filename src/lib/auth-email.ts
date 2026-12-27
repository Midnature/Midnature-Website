import "server-only";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { withinLimit } from "@/lib/server-utils";
import { serviceClient } from "@/lib/supabase/service";

/* Sign-up and password links, sent by us through the shop's own email service. Supabase still makes and checks every
   link: each works once and runs out. Used only while an email service is connected; otherwise Supabase sends its own. */
const link = (hash: string, type: "signup" | "recovery", next: string) => `${siteUrl()}/auth/callback?token_hash=${encodeURIComponent(hash)}&type=${type}&next=${encodeURIComponent(next)}`;

export type Sent = "sent" | "exists" | "busy" | "weak" | "failed";
export async function sendSignupLink(d: { full_name: string; email: string; password: string }, next: string): Promise<Sent> {
  if (!(await withinLimit("signup", 8, 3600)) || !(await emailRoom(d.email))) return "busy";
  const { data, error } = await serviceClient().auth.admin.generateLink({ type: "signup", email: d.email, password: d.password, options: { data: { full_name: d.full_name } } });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") return "exists";
    if (error.code === "weak_password") return "weak";
    console.error("Sign-up link not made", error.code, error.message);
    return "failed";
  }
  const ok = await sendEmail({ kind: "verify-email", to: d.email, subject: "Confirm your email for MIDNATURE", text: `Hello ${d.full_name},\n\nThank you for joining MIDNATURE. Confirm your email address to finish making your account:\n${link(data.properties.hashed_token, "signup", next)}\n\nThe link works once. If you didn't sign up, ignore this email and nothing will happen.\n\nMIDNATURE` });
  return ok ? "sent" : "failed";
}

export async function sendRecoveryLink(email: string): Promise<Sent> {
  if (!(await withinLimit("forgot", 8, 3600)) || !(await emailRoom(email))) return "busy";
  const { data, error } = await serviceClient().auth.admin.generateLink({ type: "recovery", email });
  if (error) { if (error.code !== "user_not_found") console.error("Reset link not made", error.code, error.message); return "exists"; }
  return (await sendEmail({ kind: "password-reset", to: email, subject: "Reset your MIDNATURE password", text: `Hello,\n\nChoose a new password for your MIDNATURE account here:\n${link(data.properties.hashed_token, "recovery", "/reset-password")}\n\nThe link works once and runs out soon. If you didn't ask for it, ignore this email: your password stays as it is.\n\nMIDNATURE` })) ? "sent" : "failed";
}
/** So a change nobody asked for doesn't go unseen. */
export const sendPasswordChanged = (email: string) => sendEmail({ kind: "password-changed", to: email, subject: "Your MIDNATURE password was changed", text: `Hello,\n\nThe password for your MIDNATURE account has just been changed.\n\nIf that was you, there is nothing to do. If it wasn't, reset your password now and reply to this email:\n${siteUrl()}/forgot-password\n\nMIDNATURE`, replyTo: SUPPORT_EMAIL });

/** At most 4 of these emails an hour to one address, whoever asks. */
async function emailRoom(email: string) {
  const { data } = await serviceClient().rpc("hit_rate_limit", { p_key: `auth-email:${email.toLowerCase()}`, p_max: 4, p_window_seconds: 3600 });
  return data === true;
}
