// What a trip asks its travellers, set per trip in the back office like an online form. Pure: the editor, the
// traveller page and the tests share it. Storage is in trip-questions-store.ts.
import { ContentError } from "./model";

export const QUESTION_TYPES = [
  ["short", "Short answer"], ["long", "Long answer"], ["single", "One choice"], ["multi", "Several choices"], ["select", "Dropdown list"],
  ["yesno", "Yes or no"], ["number", "Number"], ["date", "Date"],
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number][0];
export type Words = { en: string; th: string };
/** `per`: asked once for the whole booking, or of every traveller. */
export type Question = { id: string; type: QuestionType; label: Words; help?: Words; required: boolean; per: "booking" | "person"; options?: ({ id: string } & Words)[] };
/** The questions every trip starts with. A trip can leave any of them out; names and the contact are always asked. */
export const BUILT_IN = [["diet", "Food and allergies"], ["health", "Health conditions"], ["extras", "Extra services"], ["remarks", "Remarks"]] as const;
export type BuiltIn = (typeof BUILT_IN)[number][0];
export type QuestionSet = { questions: Question[]; hide: BuiltIn[] };
/** A trip without its own questions uses these. "private": trips Sales put together. */
export const DEFAULT_SET = "*", OWN_TRIPS = "private";
export const NO_QUESTIONS: QuestionSet = { questions: [], hide: [] };
export const MAX_QUESTIONS = 30, MAX_OPTIONS = 30;
export const hasOptions = (type: string) => type === "single" || type === "multi" || type === "select";

const line = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
const pair = (value: unknown, max: number): Words => { const v = (value || {}) as Partial<Words>; return { en: line(v.en, max), th: line(v.th, max) }; };
const ID = /^[a-z0-9]{4,16}$/;
/** What the editor sent, checked. Either language is enough; the other falls back to it. */
export function cleanSet(input: unknown): QuestionSet {
  const body = (input || {}) as { questions?: unknown; hide?: unknown }, list = Array.isArray(body.questions) ? body.questions : [];
  if (list.length > MAX_QUESTIONS) throw new ContentError(`A trip can ask up to ${MAX_QUESTIONS} questions.`);
  const ids = new Set<string>();
  const questions = list.map((raw, index): Question => {
    const q = (raw || {}) as Record<string, unknown>, at = `Question ${index + 1}`, type = QUESTION_TYPES.find(([key]) => key === q.type)?.[0], id = String(q.id || "");
    if (!type) throw new ContentError(`${at}: choose the kind of answer.`);
    if (!ID.test(id) || ids.has(id)) throw new ContentError(`${at} could not be read. Remove it and add it again.`);
    ids.add(id);
    const label = pair(q.label, 300), help = pair(q.help, 300);
    if (!label.en && !label.th) throw new ContentError(`${at}: write the question.`);
    const question: Question = { id, type, label, required: q.required === true, per: q.per === "person" ? "person" : "booking", ...(help.en || help.th ? { help } : {}) };
    if (!hasOptions(type)) return question;
    const options = (Array.isArray(q.options) ? q.options : []).map((option) => ({ id: String((option as { id?: unknown })?.id || ""), ...pair(option, 160) })).filter((option) => option.en || option.th);
    if (options.length < 2) throw new ContentError(`${at}: add at least two choices.`);
    if (options.length > MAX_OPTIONS) throw new ContentError(`${at}: up to ${MAX_OPTIONS} choices.`);
    if (options.some((option) => !ID.test(option.id)) || new Set(options.map((option) => option.id)).size !== options.length) throw new ContentError(`${at}: a choice could not be read. Remove it and add it again.`);
    return { ...question, options };
  });
  return { questions, hide: BUILT_IN.map(([key]) => key).filter((key) => Array.isArray(body.hide) && body.hide.includes(key)) };
}

/** An answer keeps the question as it was asked, so changing the questions later never changes what somebody answered. */
export type Answer = { id: string; label: string; value: string; raw: string[] };
/** A required question left empty, or an answer that does not fit its question. */
export class AnswerError extends ContentError {}
export const say = (words: Words | undefined, thai: boolean) => (thai ? words?.th || words?.en : words?.en || words?.th) || "";
const YES_NO = [{ id: "yes", en: "Yes", th: "ใช่" }, { id: "no", en: "No", th: "ไม่ใช่" }];
export const choicesOf = (q: Question) => (q.type === "yesno" ? YES_NO : hasOptions(q.type) ? q.options || [] : []);
const limitOf = (q: Question) => (q.type === "long" ? 1000 : 300);
const realDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

/** The form field of a question: once for the booking, or once for each row of travellers. */
export const fieldName = (q: Question, row = "") => (q.per === "person" ? `qp_${row}_${q.id}` : `qb_${q.id}`);
const typed = (form: FormData, name: string) => form.getAll(name).filter((v): v is string => typeof v === "string").slice(0, MAX_OPTIONS).map((v) => v.replace(/\r\n?/g, "\n").trim());
/** As typed, unchecked, so a form with a mistake can be shown again. */
export const typedAnswers = (form: FormData, questions: Question[], per: Question["per"], row = ""): Answer[] =>
  questions.filter((q) => q.per === per).map((q) => ({ id: q.id, label: "", value: "", raw: typed(form, fieldName(q, row)).map((v) => v.slice(0, 1200)) }));
export function readAnswers(form: FormData, questions: Question[], per: Question["per"], row = ""): Answer[] {
  const out: Answer[] = [];
  for (const q of questions) {
    if (q.per !== per) continue;
    const label = say(q.label, false), choices = choicesOf(q);
    let raw = typed(form, fieldName(q, row)).filter(Boolean);
    if (choices.length) {
      raw = [...new Set(raw)];
      if (raw.some((v) => !choices.some((c) => c.id === v)) || (q.type !== "multi" && raw.length > 1)) throw new AnswerError(`Choose an answer from the list: ${label}`);
    } else {
      raw = raw.slice(0, 1).map((v) => v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " "));
      if (raw[0]?.length > limitOf(q)) throw new AnswerError(`The answer is too long: ${label}`);
      if (raw[0] && q.type === "number" && !/^-?\d{1,12}(?:\.\d{1,4})?$/.test(raw[0])) throw new AnswerError(`Enter a number: ${label}`);
      if (raw[0] && q.type === "date" && !realDay(raw[0])) throw new AnswerError(`Enter a date: ${label}`);
    }
    if (!raw.length) { if (q.required) throw new AnswerError(`Please answer: ${label}`); continue; }
    out.push({ id: q.id, label, value: choices.length ? raw.map((v) => say(choices.find((c) => c.id === v), false)).join(", ") : raw[0], raw });
  }
  return out;
}
