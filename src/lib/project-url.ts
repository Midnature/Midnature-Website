/** The Supabase project's own address. Supabase also shows it with an API path on the end (…supabase.co/rest/v1/), but its
    library adds that path itself, so a copied path would be sent twice and every request would fail with a 404. */
export function projectUrl(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("NEXT_PUBLIC_SUPABASE_URL isn't a web address. It should look like https://your-project.supabase.co"); }
  return url.origin;
}
