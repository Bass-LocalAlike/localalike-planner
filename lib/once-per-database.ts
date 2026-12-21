// "CREATE TABLE IF NOT EXISTS" is only needed once for each running copy of the app, not on every request.
// The first caller runs it and later callers wait for that same run. A failed run is forgotten, so the next
// request tries again.
const done = new WeakMap<object, Map<string, Promise<unknown>>>();
export function oncePerDatabase(db: object, name: string, run: () => Promise<unknown>): Promise<unknown> {
  let runs = done.get(db);
  if (!runs) done.set(db, (runs = new Map()));
  let ready = runs.get(name);
  if (!ready) {
    ready = run();
    runs.set(name, ready);
    ready.catch(() => { if (runs.get(name) === ready) runs.delete(name); });
  }
  return ready;
}
