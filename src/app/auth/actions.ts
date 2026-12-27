"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { safeNext } from "@/lib/auth";
import { sendPasswordChanged, sendRecoveryLink, sendSignupLink } from "@/lib/auth-email";
import { emailReady } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { userClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/server-utils";

const email = z.email("Enter a valid email address").max(200);
const password = z.string().min(8, "Use at least 8 characters for the password").max(72, "Use 72 characters or fewer");

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const e = email.safeParse(f.get("email"));
  if (!e.success) return { error: e.error.issues[0].message };
  const supabase = await userClient();
  const { error } = await supabase.auth.signInWithPassword({ email: e.data, password: String(f.get("password") ?? "") });
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Confirm your email first. The link is in the message we sent you. To get a new one, sign up again with the same email." };
    if (error.status === 429) return { error: "Too many tries. Wait a few minutes and try again." };
    return { error: "That email and password don't match." };
  }
  await supabase.rpc("claim_guest_orders").then(({ error: e }) => e && console.error("Guest orders not joined", e.message));
  redirect(safeNext(f.get("next")));
}

export async function signup(_: FormState, f: FormData): Promise<FormState> {
  const d = z.object({ full_name: z.string().trim().min(2, "Enter your name").max(120), email, password }).safeParse(Object.fromEntries(f));
  if (!d.success) return { error: d.error.issues[0].message };
  const next = safeNext(f.get("next"));
  // Same answer whether or not the address already has an account.
  const check: FormState = { ok: `Check your email for a link to finish signing up.${next.startsWith("/checkout") ? " Open it in this browser and you'll come back to your checkout, with your cart and details kept." : ""} If you already have an account, sign in instead.` };
  if (emailReady()) {
    const r = await sendSignupLink(d.data, next);
    if (r === "weak") return { error: "Choose a stronger password." };
    if (r === "busy") return { error: "Too many tries. Wait a while and try again." };
    return r === "failed" ? { error: "We couldn't send the confirmation email. Try again in a moment." } : check;
  }
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signUp({
    email: d.data.email, password: d.data.password,
    options: { data: { full_name: d.data.full_name }, emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error?.code === "weak_password") return { error: "Choose a stronger password." };
  if (error?.status === 429) return { error: "Too many tries. Wait a few minutes and try again." };
  if (error && error.code !== "user_already_exists") {
    console.error("Signup failed", error);
    return { error: "We couldn't create the account. Try again in a moment." };
  }
  if (data?.session) redirect(next);
  return check;
}

export async function forgot(_: FormState, f: FormData): Promise<FormState> {
  const e = email.safeParse(f.get("email"));
  if (!e.success) return { error: e.error.issues[0].message };
  const sent: FormState = { ok: "If that email has an account, a reset link is on its way." };
  if (emailReady()) {
    const r = await sendRecoveryLink(e.data);
    return r === "busy" ? { error: "Too many tries. Wait a while and try again." } : sent;
  }
  const { error } = await (await userClient()).auth.resetPasswordForEmail(e.data, { redirectTo: `${siteUrl()}/auth/callback?next=/reset-password` });
  if (error?.status === 429) return { error: "Too many tries. Wait a few minutes and try again." };
  if (error) console.error("Password reset email failed", error);
  return sent;
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  const p = password.safeParse(f.get("password"));
  if (!p.success) return { error: p.error.issues[0].message };
  const { data, error } = await (await userClient()).auth.updateUser({ password: p.data });
  if (error) return { error: error.code === "same_password" ? "Choose a password you haven't used here before." : "The reset link has expired. Ask for a new one." };
  const to = data.user?.email;
  if (to) after(() => sendPasswordChanged(to));
  redirect("/account");
}

export async function logout() {
  await (await userClient()).auth.signOut();
  redirect("/");
}
