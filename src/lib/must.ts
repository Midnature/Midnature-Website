/** Unwraps a Supabase result, or throws so the error page shows instead of a half-empty screen. */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}
