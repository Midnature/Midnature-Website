import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "@/lib/env";

/** Reads only what any visitor may read. No cookies, so pages using it can be cached. */
export const publicClient = () =>
  createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false, autoRefreshToken: false } });
