import "server-only";
import type { CompanyRecord } from "@/lib/company/modules";
import { financeSummary, projectExpenseRows, type FinanceState } from "@/lib/projects/finance-model";
import { breakEven, fingerprint, validPrice, type Behaviour, type BreakEven, type CostLine, type CostMark, type Confirmation } from "./break-even";

type Db = D1Database;
export class BreakEvenError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Tables made on first use (migration M-2026-12-26-06). */
export async function breakEvenTables(db: Db) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS departure_cost_marks (project_id TEXT NOT NULL, expense_id TEXT NOT NULL, behaviour TEXT NOT NULL, people INTEGER, marked_by TEXT NOT NULL, marked_at TEXT NOT NULL, PRIMARY KEY (project_id, expense_id))"),
    db.prepare("CREATE TABLE IF NOT EXISTS departure_breakeven (project_id TEXT PRIMARY KEY, price INTEGER NOT NULL, fingerprint TEXT NOT NULL, confirmed_by TEXT NOT NULL, confirmed_at TEXT NOT NULL)"),
  ]);
}

const approved = (c: CompanyRecord) => ["Approved", "Reimbursed"].includes(c.status);
/**
 * The Project's costs, one line per expense, counted exactly as financeSummary counts them: incurred cost less its
 * credit notes, and each planned commitment's part not yet incurred. Refused if the lines do not add up to the
 * summary's own total, so this can never become a second cost calculation.
 */
export function costLines(state: FinanceState, claims: CompanyRecord[], projectId: string): CostLine[] {
  const rows = projectExpenseRows(claims, projectId).filter(approved);
  const incurred = rows.filter((c) => c.expenseDetail!.recognition === "Incurred"), planned = rows.filter((c) => c.expenseDetail!.recognition === "Planned");
  const credits = state.credits.filter((c) => c.projectId === projectId);
  const lines: CostLine[] = [
    ...incurred.map((c) => ({ expenseId: c.id, label: c.title || c.fields.category || c.id, costSatang: c.amounts.recognisedCostSatang - credits.filter((x) => x.expenseId === c.id).reduce((n, x) => n + x.costSatang, 0) })),
    ...planned.map((c) => ({ expenseId: c.id, label: (c.title || c.fields.category || c.id) + " (planned)", costSatang: Math.max(0, c.amounts.recognisedCostSatang - incurred.filter((e) => e.expenseDetail!.commitmentRef === c.id).reduce((n, e) => n + e.amounts.recognisedCostSatang, 0)) })),
  ];
  const summary = financeSummary(state, claims, [], projectId, null);
  const total = lines.reduce((n, l) => n + l.costSatang, 0);
  if (total !== summary.actualExpensesSatang + summary.outstandingCommitmentsSatang) throw new BreakEvenError("This Project's costs could not be split per expense. Check them on the Project's Finance tab.", 409);
  return lines;
}

type MarkRow = { expense_id: string; behaviour: string; people: number | null };
async function marksOf(db: Db, projectId: string): Promise<CostMark[]> {
  const rows = (await db.prepare("SELECT expense_id, behaviour, people FROM departure_cost_marks WHERE project_id=?").bind(projectId).all<MarkRow>()).results || [];
  return rows.filter((r) => r.behaviour === "fixed" || r.behaviour === "per_person").map((r) => ({ expenseId: r.expense_id, behaviour: r.behaviour as Behaviour, people: r.people }));
}
async function confirmationOf(db: Db, projectId: string): Promise<Confirmation | null> {
  const r = await db.prepare("SELECT price, fingerprint, confirmed_by, confirmed_at FROM departure_breakeven WHERE project_id=?").bind(projectId).first<{ price: number; fingerprint: string; confirmed_by: string; confirmed_at: string }>();
  return r ? { pricePerPersonSatang: r.price, fingerprint: r.fingerprint, by: r.confirmed_by, at: r.confirmed_at } : null;
}

export async function breakEvenFor(db: Db, state: FinanceState, claims: CompanyRecord[], projectId: string): Promise<BreakEven & { confirmation: Confirmation | null }> {
  await breakEvenTables(db);
  let lines: CostLine[];
  try { lines = costLines(state, claims, projectId); }
  catch (error) { return { ...breakEven([], [], null), missing: [error instanceof Error ? error.message : "Costs unavailable."], confirmation: null }; }
  const [marks, confirmation] = await Promise.all([marksOf(db, projectId), confirmationOf(db, projectId)]);
  return { ...breakEven(lines, marks, confirmation), confirmation };
}

/** Finance marks one cost. Only an approved cost of this Project can be marked. */
export async function markCost(db: Db, state: FinanceState, claims: CompanyRecord[], input: { projectId: string; expenseId: string; behaviour: unknown; people: unknown }, actor: string) {
  await breakEvenTables(db);
  const lines = costLines(state, claims, input.projectId);
  if (!lines.some((l) => l.expenseId === input.expenseId)) throw new BreakEvenError("Choose an approved cost of this Project.");
  if (input.behaviour !== "fixed" && input.behaviour !== "per_person") throw new BreakEvenError("Mark the cost as fixed or per-person.");
  const people = input.behaviour === "per_person" ? Number(input.people) : null;
  if (people !== null && !(Number.isSafeInteger(people) && people > 0 && people <= 100000)) throw new BreakEvenError("Enter how many people this per-person cost covers.");
  await db.prepare("INSERT INTO departure_cost_marks (project_id, expense_id, behaviour, people, marked_by, marked_at) VALUES (?,?,?,?,?,?) ON CONFLICT(project_id, expense_id) DO UPDATE SET behaviour=excluded.behaviour, people=excluded.people, marked_by=excluded.marked_by, marked_at=excluded.marked_at")
    .bind(input.projectId, input.expenseId, input.behaviour, people, actor, new Date().toISOString()).run();
}

/** Finance confirms the current marks and the price per person. The confirmation lapses if any input changes later. */
export async function confirmInputs(db: Db, state: FinanceState, claims: CompanyRecord[], input: { projectId: string; pricePerPersonSatang: unknown }, actor: string) {
  await breakEvenTables(db);
  const price = Number(input.pricePerPersonSatang);
  if (!validPrice(price)) throw new BreakEvenError("Enter the price per person.");
  const lines = costLines(state, claims, input.projectId), marks = await marksOf(db, input.projectId);
  const check = breakEven(lines, marks, { pricePerPersonSatang: price, fingerprint: fingerprint(lines, marks, price), by: actor, at: "" });
  if (check.missing.length) throw new BreakEvenError(check.missing.join(" "));
  await db.prepare("INSERT INTO departure_breakeven (project_id, price, fingerprint, confirmed_by, confirmed_at) VALUES (?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET price=excluded.price, fingerprint=excluded.fingerprint, confirmed_by=excluded.confirmed_by, confirmed_at=excluded.confirmed_at")
    .bind(input.projectId, price, check.fingerprint, actor, new Date().toISOString()).run();
}
