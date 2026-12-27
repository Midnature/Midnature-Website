/** Where customers write to. Admin > Settings > Support email replaces it. Safe in the browser. */
export const SUPPORT_EMAIL = "info@midnature.com";
/** Opens the visitor's own email app with the address, and a subject if there is one, filled in. */
export const mailto = (to: string, subject?: string, body?: string) => {
  const q = [subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(body)}`].filter(Boolean).join("&");
  return `mailto:${to}${q ? `?${q}` : ""}`;
};
