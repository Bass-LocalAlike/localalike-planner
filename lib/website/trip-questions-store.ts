// Where each trip's questions are kept. A trip without its own uses the default set; a trip can also have an empty set.
import { env } from "cloudflare:workers";
import { oncePerDatabase } from "../once-per-database";
import { ContentError } from "./model";
import { DEFAULT_SET, NO_QUESTIONS, OWN_TRIPS, cleanSet, type QuestionSet } from "./trip-questions";

export const QUESTIONS_SCHEMA = "CREATE TABLE IF NOT EXISTS trip_questions (slug TEXT PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)";
async function database() {
  if (!env.DB) throw new ContentError("Question storage is unavailable.", 503);
  const db = env.DB;
  await oncePerDatabase(db, "trip_questions", () => db.prepare(QUESTIONS_SCHEMA).run());
  return db;
}
type Row = { slug: string; data: string; revision: number; updated_by: string; updated_at: string };
const parse = (data: string): QuestionSet => { try { const set = JSON.parse(data) as Partial<QuestionSet>; return { questions: set.questions || [], hide: set.hide || [] }; } catch { return NO_QUESTIONS; } };
const slugOf = (value: unknown) => {
  if (value === DEFAULT_SET || value === OWN_TRIPS || (typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,139}$/.test(value))) return value as string;
  throw new ContentError("Choose a trip.");
};

/** What a booking of this trip is asked. */
export async function questionsFor(slug: string): Promise<QuestionSet> {
  const rows = (await (await database()).prepare("SELECT slug,data FROM trip_questions WHERE slug IN (?,?)").bind(slug, DEFAULT_SET).all<Row>()).results || [];
  const row = rows.find((item) => item.slug === slug) || rows.find((item) => item.slug === DEFAULT_SET);
  return row ? parse(row.data) : NO_QUESTIONS;
}
export type SavedSet = QuestionSet & { slug: string; own: boolean; revision: number; updatedBy: string; updatedAt: string };
/** For the editor: the trip's own questions, or the default ones it uses until it has its own. */
export async function editableSet(value: unknown): Promise<SavedSet> {
  const slug = slugOf(value), db = await database();
  const own = await db.prepare("SELECT slug,data,revision,updated_by,updated_at FROM trip_questions WHERE slug=?").bind(slug).first<Row>();
  if (own) return { ...parse(own.data), slug, own: true, revision: own.revision, updatedBy: own.updated_by, updatedAt: own.updated_at };
  return { ...(await questionsFor(slug)), slug, own: false, revision: 0, updatedBy: "", updatedAt: "" };
}
/** Trips that have their own questions, to copy from. */
export async function setsToCopy() {
  const rows = (await (await database()).prepare("SELECT slug,data FROM trip_questions ORDER BY updated_at DESC LIMIT 200").all<Row>()).results || [];
  return rows.map((row) => ({ slug: row.slug, count: parse(row.data).questions.length })).filter((row) => row.count);
}
export async function saveSet(actor: string, value: unknown, input: unknown, revision: unknown): Promise<SavedSet> {
  const slug = slugOf(value), set = cleanSet(input), db = await database(), at = new Date().toISOString(), known = Math.trunc(Number(revision)) || 0;
  const saved = known
    ? await db.prepare("UPDATE trip_questions SET data=?,revision=revision+1,updated_by=?,updated_at=? WHERE slug=? AND revision=?").bind(JSON.stringify(set), actor, at, slug, known).run()
    : await db.prepare("INSERT OR IGNORE INTO trip_questions (slug,data,revision,updated_by,updated_at) VALUES (?,?,1,?,?)").bind(slug, JSON.stringify(set), actor, at).run();
  if (!saved.meta.changes) throw new ContentError("Someone else changed these questions. Reload to see their change.", 409);
  return editableSet(slug);
}
/** The trip goes back to the default questions. What travellers already answered stays with their bookings. */
export async function resetSet(value: unknown, revision: unknown): Promise<SavedSet> {
  const slug = slugOf(value), done = await (await database()).prepare("DELETE FROM trip_questions WHERE slug=? AND revision=?").bind(slug, Math.trunc(Number(revision)) || 0).run();
  if (!done.meta.changes) throw new ContentError("Someone else changed these questions. Reload to see their change.", 409);
  return editableSet(slug);
}
