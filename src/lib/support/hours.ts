const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const DAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
export type Hours = Partial<Record<(typeof DAYS)[number], [string, string]>>;

const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; };

/** What to honestly tell someone about when a person will answer. Hours are India time. */
export function whenHuman(hours: Hours, note: string | null, now = new Date()): { open: boolean | null; text: string } {
  const extra = note ? ` ${note.replace(/\.?$/, ".")}` : "";
  if (!Object.keys(hours).length) return { open: null, text: `Nobody is live in this chat right now. A person from our team will read this and reply.${extra}` };
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  const time = ist.toISOString().slice(11, 16), day = ist.getUTCDay();
  const t = hours[DAYS[day]];
  if (t && time >= t[0] && time < t[1]) return { open: true, text: `Our team is at work until ${clock(t[1])} today. Someone will reply as soon as they're free.${extra}` };
  for (let i = 0; i < 8; i++) {
    const d = DAYS[(day + i) % 7], h = hours[d];
    if (!h || (i === 0 && time >= h[0])) continue;
    return { open: false, text: `Our team is away just now. Someone will reply after we open ${i === 0 ? "today" : i === 1 ? "tomorrow" : "on " + DAY_NAMES[d]} at ${clock(h[0])}, India time.${extra}` };
  }
  return { open: false, text: `Our team is away just now and will reply when they're back.${extra}` };
}
