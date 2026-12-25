export const WELCOME_KEY = "mn-welcome";
/** After someone signs up, the welcome popup has done its job and doesn't come back in this browser. */
export const welcomed = () => { try { localStorage.setItem(WELCOME_KEY, String(Date.now() + 3650 * 864e5)); } catch {} };
