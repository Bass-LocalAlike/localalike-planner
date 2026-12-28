// A collaborator who signed in with an emailed code has a session kept in Supabase, which the worker entry cannot read.
// The application knows who it is while it answers, so it leaves the address here for that same request. The key is
// the request's own Cloudflare context: nothing is shared between requests or kept after one.
const KEY = Symbol.for("la.audit.guests"), CONTEXT = Symbol.for("__cloudflare-context__");
type Notes = WeakMap<object, string>;
// On globalThis because the application and the worker entry are bundled separately and each has its own copy of this file.
const notes = (): Notes => { const shared = globalThis as unknown as Record<symbol, Notes | undefined>; return (shared[KEY] ??= new WeakMap()); };

export function noteGuest(email: string): void {
  try {
    const context = (Reflect.get(globalThis, CONTEXT) as { ctx?: object } | undefined)?.ctx;
    if (context && email) notes().set(context, email);
  } catch { /* the log goes without it; the request does not notice */ }
}
export const guestOf = (context: object): string => notes().get(context) ?? "";
