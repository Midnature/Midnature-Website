const MARK = /\n+\s*From MIHI['’]s notebook:\s*/i;

/** A story can end with a line that starts "From MIHI's notebook:". That line is shown as her note, under the story. */
export function splitNote(description: string | null | undefined): { story: string; note: string | null } {
  const [story = "", note] = (description ?? "").replace(/\r/g, "").split(MARK);
  return { story: story.trim(), note: note?.trim() || null };
}
