import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { changed } from "../cache-version";
import { bangkok, active, withOffers, type EventRow } from "./program-offer";
import type { Trip } from "../website/model";
export const offerSchema =
  "CREATE TABLE IF NOT EXISTS program_offer_log(seq INTEGER PRIMARY KEY, data TEXT NOT NULL)";
async function db() {
  const d = env.DB!;
  await oncePerDatabase(d, "program_offer_log", () =>
    d.prepare(offerSchema).run(),
  );
  return d;
}
export async function history() {
  const rows = await (await db())
    .prepare("SELECT seq,data FROM program_offer_log ORDER BY seq DESC")
    .all<{ seq: number; data: string }>();
  return rows.results.map(
    ({ seq, data }) => ({ ...JSON.parse(data), seq }) as EventRow,
  );
}
export async function append(event: EventRow, version: number) {
  const result = await (
    await db()
  )
    .prepare(
      "INSERT INTO program_offer_log(seq,data) SELECT ?,? WHERE (SELECT coalesce(max(seq),0) FROM program_offer_log)=?",
    )
    .bind(version + 1, JSON.stringify(event), version)
    .run();
  // Pages that only show prices keep promotions for a moment: tell every running copy that they changed.
  if (result.meta.changes === 1) await changed("offers");
  return result.meta.changes === 1;
}
export async function applyOffers(trips: Trip[]) {
  // Fetch only the latest effective version of each campaign. A pending edit is invisible to checkout.
  const now = bangkok();
  const result = await (
    await db()
  )
    .prepare(
      `SELECT data FROM program_offer_log
 WHERE seq IN (SELECT max(seq) FROM program_offer_log WHERE json_extract(data,'$.state') IN ('live','cancelled') GROUP BY json_extract(data,'$.id'))
 AND json_extract(data,'$.state')='live' AND json_extract(data,'$.starts')<=?1 AND json_extract(data,'$.ends')>=?1 ORDER BY seq DESC`,
    )
    .bind(now)
    .all<{ data: string }>();
  if (!result.results.length) return trips;
  const offers = active(
    result.results.map((r) => JSON.parse(r.data) as EventRow),
    now,
  );
  return trips.map((t) =>
    offers.has(t.slug)
      ? { ...t, pricing: withOffers(t.pricing, offers.get(t.slug)) }
      : t,
  );
}
