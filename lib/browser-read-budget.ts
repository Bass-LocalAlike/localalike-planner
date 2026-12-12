/** Background reads are fallbacks; explicit refresh and confirmed save events remain immediate. */
export const STUDIO_REFRESH_MS=5*60*1000;
export const WORKFORCE_REFRESH_MS=60*1000;
export const OFFICE_LAYOUT_REFRESH_MS=5*60*1000;
// Three opportunities within the existing 45-second presence expiry.
export const OFFICE_PRESENCE_REFRESH_MS=15*1000;
