/** What a member pays: the percentage off the full price, or today's price if that is lower. The server works out the real one. */
export const memberPrice = (v: { price_paise: number; mrp_paise: number }, percent: number) => Math.min(v.price_paise, Math.round((Math.max(v.mrp_paise, v.price_paise) * (100 - percent)) / 100));
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
