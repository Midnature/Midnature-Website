"use client";
import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "@/lib/env";

export const browserClient = () => createBrowserClient(supabaseUrl(), supabaseKey());
