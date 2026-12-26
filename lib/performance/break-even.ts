// Break-even for a departure Project (approved rule, 26 Dec 2026).
//
// Finance marks each of the Project's costs as fixed or per-person (giving, for a per-person cost, how many people it
// covers) and confirms the price per person. Break-even shows only when every input is confirmed and valid; any
// missing, invalid or since-changed input leaves it empty with the reasons. The count itself comes from
// lib/performance/metrics.ts breakEvenParticipants, the one shared formula. Money in satang.
import { breakEvenParticipants } from "./metrics";

export type CostLine = { expenseId: string; label: string; costSatang: number };
export type Behaviour = "fixed" | "per_person";
export type CostMark = { expenseId: string; behaviour: Behaviour; people: number | null };
export type Confirmation = { pricePerPersonSatang: number; fingerprint: string; by: string; at: string };

export type BreakEven = {
  fixedSatang: number | null; variablePerPersonSatang: number | null; pricePerPersonSatang: number | null;
  breakEven: number | null; missing: string[]; fingerprint: string; lines: (CostLine & { mark: CostMark | null })[];
};

const validPeople = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 100000;
export const validPrice = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

/** A short, stable digest of the inputs, so a confirmation stops counting as soon as any of them changes. */
export function fingerprint(lines: CostLine[], marks: CostMark[], price: number | null) {
  const byId = new Map(marks.map((m) => [m.expenseId, m]));
  const text = [...lines].sort((a, b) => a.expenseId.localeCompare(b.expenseId))
    .map((l) => { const m = byId.get(l.expenseId); return `${l.expenseId}:${l.costSatang}:${m?.behaviour || "-"}:${m?.people ?? "-"}`; }).join("|") + "#" + (price ?? "-");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0") + ":" + text.length;
}

export function breakEven(lines: CostLine[], marks: CostMark[], confirmation: Confirmation | null): BreakEven {
  const byId = new Map(marks.map((m) => [m.expenseId, m]));
  const missing: string[] = [];
  const counted = lines.filter((l) => l.costSatang > 0);
  if (!counted.length) missing.push("No approved costs on this Project yet.");
  const unmarked = counted.filter((l) => !byId.has(l.expenseId));
  if (unmarked.length) missing.push(`${unmarked.length} cost${unmarked.length === 1 ? "" : "s"} not marked as fixed or per-person.`);
  const badPeople = counted.filter((l) => byId.get(l.expenseId)?.behaviour === "per_person" && !validPeople(byId.get(l.expenseId)?.people));
  if (badPeople.length) missing.push(`${badPeople.length} per-person cost${badPeople.length === 1 ? "" : "s"} without a valid number of people.`);
  const price = confirmation && validPrice(confirmation.pricePerPersonSatang) ? confirmation.pricePerPersonSatang : null;
  if (!confirmation) missing.push("Finance has not confirmed the inputs and price per person.");
  else if (price === null) missing.push("The confirmed price per person is not valid.");
  const print = fingerprint(lines, marks, price);
  if (confirmation && confirmation.fingerprint !== print) missing.push("Costs or marks changed since Finance confirmed them.");

  const fixed = counted.filter((l) => byId.get(l.expenseId)?.behaviour === "fixed").reduce((n, l) => n + l.costSatang, 0);
  const variable = counted.filter((l) => byId.get(l.expenseId)?.behaviour === "per_person" && validPeople(byId.get(l.expenseId)?.people))
    .reduce((n, l) => n + l.costSatang / (byId.get(l.expenseId)!.people as number), 0);
  const variablePerPerson = Math.round(variable);
  if (!missing.length && price !== null && price <= variablePerPerson) missing.push("The price per person does not cover the per-person cost.");
  const ok = missing.length === 0;
  return {
    fixedSatang: ok ? fixed : null, variablePerPersonSatang: ok ? variablePerPerson : null, pricePerPersonSatang: ok ? price : null,
    breakEven: ok ? breakEvenParticipants(fixed, price, variablePerPerson) : null,
    missing, fingerprint: print, lines: lines.map((l) => ({ ...l, mark: byId.get(l.expenseId) || null })),
  };
}
