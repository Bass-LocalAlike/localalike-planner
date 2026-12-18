/** After this browser saves a sales record, its reads ask the server for current data for a short while. */
let wrote = 0;
if (typeof window !== 'undefined') window.addEventListener('sales-master-updated', () => { wrote = Date.now(); });
export const freshRead = (now = Date.now()) => now - wrote < 15000;