import { env } from "cloudflare:workers";
import { oncePerDatabase } from "./once-per-database";
import { oneRead, spread } from "./shared-cache.mjs";

// What each running copy of the app keeps in memory is its own, so a save made through one copy is unknown to the
// others. A number per kept thing lives in the database: whoever saves raises it, and every copy looks at it again
// after a few seconds. Looking is one row by its key, far cheaper than reading the thing again.
const LOOK_MS = 5_000;
const known = new Map<string, { n: number; until: number }>();

async function table() {
  const db = env.DB!;
  await oncePerDatabase(db, "cache_versions", () => db.prepare("CREATE TABLE IF NOT EXISTS cache_versions(name TEXT PRIMARY KEY,n INTEGER NOT NULL)").run());
  return db;
}

/** The number now, at most a few seconds old. null when it cannot be read: keep what you have and let it expire by age. */
export async function versionOf(name: string): Promise<number | null> {
  const kept = known.get(name);
  if (kept && Date.now() < kept.until) return kept.n;
  return oneRead("version@" + name, async () => {
    try {
      const row = await (await table()).prepare("SELECT n FROM cache_versions WHERE name=?").bind(name).first<{ n: number }>();
      const n = Number(row?.n || 0);
      known.set(name, { n, until: Date.now() + spread(LOOK_MS) });
      return n;
    } catch { return null; }
  });
}

/** Call after a save. This copy sees it at once and the others within a few seconds. A failure is not the save's failure. */
export async function changed(name: string) {
  known.delete(name);
  try { await (await table()).prepare("INSERT INTO cache_versions(name,n) VALUES(?,1) ON CONFLICT(name) DO UPDATE SET n=n+1").bind(name).run(); } catch { /* the other copies still expire by age */ }
}
