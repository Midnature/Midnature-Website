import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { userClient } from "@/lib/supabase/server";

export const getUser = cache(async () => {
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export async function requireUser(next: string) {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { user, supabase: await userClient() };
}

const checkAdmin = cache(async () => {
  if (!(await getUser())) return false;
  const { data } = await (await userClient()).rpc("is_admin");
  return data === true;
});

/** Every admin page, action and download calls this. The database then checks again on its own. */
export async function requireAdmin() {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  if (!(await checkAdmin())) notFound();
  return { user, supabase: await userClient() };
}

export const isAdmin = checkAdmin;

/** Only ever send people back to a page on this site. */
export const safeNext = (value: unknown, fallback = "/account") =>
  typeof value === "string" && /^\/(?![/\\])[^\\\s]*$/.test(value) ? value : fallback;
