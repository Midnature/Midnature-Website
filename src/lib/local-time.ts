/** A timestamp as the value of a datetime-local box, in India time. */
export const localValue = (t: string | null | undefined) => (t ? new Date(Date.parse(t) + 5.5 * 3600e3).toISOString().slice(0, 16) : "");
