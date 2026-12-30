import {offerSchema} from "../promotions/program-store";
import {taskSchema} from "../programs/direct-tasks";
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { QUESTIONS_SCHEMA } from "./trip-questions-store";

// When the web address of a trip, attraction, article or page is changed in the back office, the earlier
// address is remembered here so that links and search results that still point to it are forwarded.
export type MoveKind = "trip" | "attraction" | "post" | "page";
type Db = NonNullable<typeof env.DB>;
const table = (db: Db) => oncePerDatabase(db, "website_slug_moves", () => db.prepare("CREATE TABLE IF NOT EXISTS website_slug_moves (kind TEXT NOT NULL,old TEXT NOT NULL,new TEXT NOT NULL,moved_at TEXT NOT NULL,moved_by TEXT NOT NULL,PRIMARY KEY(kind,old))").run());

/** Statements that record `from` now living at `to`. Run them together with the change itself. */
export async function moveStatements(db: Db, kind: MoveKind, from: string, to: string, actor: string) {
  await table(db);
  const at = new Date().toISOString();
  return [
    db.prepare("INSERT OR REPLACE INTO website_slug_moves (kind,old,new,moved_at,moved_by) VALUES (?,?,?,?,?)").bind(kind, from, to, at, actor),
    // Addresses that forwarded to the earlier one forward straight to the new one.
    db.prepare("UPDATE website_slug_moves SET new=? WHERE kind=? AND new=?").bind(to, kind, from),
    // The new address is a page again, so it no longer forwards anywhere.
    db.prepare("DELETE FROM website_slug_moves WHERE kind=? AND old=?").bind(kind, to),
    ...(kind === "trip" ? [
      db.prepare(offerSchema),
      db.prepare("UPDATE program_offer_log SET data=json_set(data,'$.targets',json((SELECT json_group_array(CASE value WHEN ?1 THEN ?2 ELSE value END) FROM json_each(data,'$.targets')))) WHERE EXISTS(SELECT 1 FROM json_each(data,'$.targets') WHERE value=?1)").bind(from,to),
      db.prepare(taskSchema),db.prepare("UPDATE program_task_history SET slug=? WHERE slug=?").bind(to,from),
      db.prepare("CREATE TABLE IF NOT EXISTS channel_rules(slug TEXT PRIMARY KEY,allowed TEXT NOT NULL)"),
      db.prepare("UPDATE channel_rules SET slug=? WHERE slug=?").bind(to,from),
      // Prices agreed with one partner are kept under the program's address.
      ...["partner_prices", "program_partner_net"].flatMap((name) => [db.prepare(`CREATE TABLE IF NOT EXISTS ${name}(org TEXT,slug TEXT,service TEXT,band TEXT,net INTEGER NOT NULL,PRIMARY KEY(org,slug,service,band))`), db.prepare(`UPDATE OR REPLACE ${name} SET slug=? WHERE slug=?`).bind(to, from)]),
      // A program's trip links follow either side's new address (program_trip_links, M-2026-12-26-07).
      db.prepare("CREATE TABLE IF NOT EXISTS program_trip_links (program_slug TEXT NOT NULL, trip_slug TEXT NOT NULL PRIMARY KEY, linked_by TEXT NOT NULL, linked_at TEXT NOT NULL)"),
      db.prepare("UPDATE program_trip_links SET program_slug=? WHERE program_slug=?").bind(to, from),
      db.prepare("UPDATE OR REPLACE program_trip_links SET trip_slug=? WHERE trip_slug=?").bind(to, from),
      // What the trip asks its travellers.
      db.prepare(QUESTIONS_SCHEMA), db.prepare("UPDATE OR REPLACE trip_questions SET slug=? WHERE slug=?").bind(to, from),
      db.prepare("CREATE TABLE IF NOT EXISTS website_payment_off (trip TEXT PRIMARY KEY,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL)"), db.prepare("UPDATE OR REPLACE website_payment_off SET trip=? WHERE trip=?").bind(to, from)] : []),
  ];
}
/** Where an address that no longer exists was moved to; null when it was never moved or storage cannot be read. */
export async function movedTo(kind: MoveKind, slug: string): Promise<string | null> {
  try {
    if (!env.DB || !/^[a-z0-9][a-z0-9-]{0,139}$/.test(slug)) return null;
    await table(env.DB);
    return (await env.DB.prepare("SELECT new FROM website_slug_moves WHERE kind=? AND old=?").bind(kind, slug).first<{ new: string }>())?.new || null;
  } catch { return null; }
}
