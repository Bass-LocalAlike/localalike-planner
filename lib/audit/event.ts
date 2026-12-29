// Turns one request into what the audit log may keep. An allow-list: the action's name, the record's ID (and its title
// where that cannot be a customer's), and the NAMES of the fields that were sent. No field's value is ever returned.
import { routeFor, type Route } from "./routes";

export type Body = Record<string, unknown> | null;
export type Details = { action: string; recordId: string; recordName: string; fields: string[] };

const ACTION_KEYS = ["action", "op", "command", "mode"];
/** Said in the body beside the action, and part of what was done: "decide" alone does not say what was decided. */
const DECISIONS = new Set(["approve", "reject", "decline", "revise", "changes"]);
const ID_KEYS = ["id", "recordId", "taskId", "contentId", "collaborationId", "deliverableId", "creatorId", "ideaId", "boardId", "kpiId", "orderId", "projectId", "slug", "tripSlug"];
const TITLE_KEYS = ["title", "name", "topic", "Topic / Campaign", "Task Description", "Project Name", "Event / Exhibition Name", "Idea Title"];
/** Objects whose own field names say more than theirs ("changes", "data" and so on). */
const HOLDERS = new Set(["changes", "fields", "data", "record", "settings", "permissions", "patch", "promotion", "unit", "change", "category", "template", "brief"]);
/** Bookkeeping of the request itself, not something a person changed. */
const PLUMBING = /^(?:action|op|command|mode|step|decision|sheet|kind|type|module|request_?id|mutation(?:_?id)?|nonce|revision|rev|version|expected.*|previous|write|key|.*token.*|.*secret.*|.*password.*|challenge|code|url)$/i;

const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
/** Long unbroken hex or base64, and the prefixes of keys we use: a link's token, never a record's ID. */
const secretShaped = (value: string) => /[a-f0-9]{33,}/i.test(value) || /^(?:sk|pk|rk|whsec|la)_|^EAA[A-Za-z0-9]{8}/.test(value) || (value.length >= 32 && !/[-_:. ]/.test(value));
const word = (value: unknown) => (typeof value === "string" && /^[A-Za-z][\w.:-]{0,59}$/.test(value) && !secretShaped(value) ? value : "");

function idOf(value: unknown, person: boolean): string {
  if (typeof value === "number") return Number.isSafeInteger(value) ? String(value) : "";
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (person && /^[^\s@]{1,80}@[^\s@]{1,80}$/.test(text)) return text.toLowerCase();
  // A run of digits as long as a phone number is not taken for an ID.
  return /^[A-Za-z0-9][\w:.-]{0,99}$/.test(text) && !/^\d{9,}$/.test(text) && !secretShaped(text) ? text : "";
}

/** Titles are written by people, so an email address, web address or phone number inside one is taken out. */
const titleOf = (value: unknown) =>
  typeof value === "string"
    ? value.replace(/https?:\/\/\S+/g, "…").replace(/\S+@\S+/g, "…").replace(/\+?\d(?:[\s().-]?\d){7,}/g, "…").replace(/\s+/g, " ").trim().slice(0, 120)
    : "";

/** A name of a field, not something typed by a person that is used as a key: no address, long number or long code. */
const fieldName = (name: string) => /^[\p{L}_][\p{L}\p{M}\p{N} _./&()'-]{0,59}$/u.test(name) && !/\d{5,}/.test(name) && !secretShaped(name);

/** The body of a form: only its words, never a file. The marks React puts on a page's own form are dropped. */
export function formBody(form: FormData): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  form.forEach((value, name) => {
    const key = name.replace(/^\d+_/, "");
    if (key && !key.startsWith("$")) body[key] = typeof value === "string" ? value : "";
  });
  return body;
}

/** A tool call names its tool and arguments one level down. */
function unwrap(path: string, body: Body): Body {
  if (path !== "/mcp" || !body) return body;
  const params = body.method === "tools/call" && plain(body.params) ? body.params : null;
  return params ? { ...(plain(params.arguments) ? params.arguments : {}), action: params.name, step: plain(params.arguments) ? params.arguments.action : "" } : {};
}

export function detailsOf(path: string, query: URLSearchParams, sent: Body): Details {
  const route: Route = routeFor(path), body = unwrap(path, sent) ?? {}, person = route.person === true;
  let action = "";
  for (const key of ACTION_KEYS) if ((action = word(body[key]))) break;
  const step = word(body.step), decision = typeof body.decision === "string" && DECISIONS.has(body.decision) ? body.decision : "";
  for (const extra of [step, decision]) if (action && /^[a-z_-]{1,30}$/i.test(extra)) action += "." + extra;

  const inside = Object.entries(body).filter(([key, value]) => HOLDERS.has(key) && plain(value)).map(([, value]) => value as Record<string, unknown>);
  const keys = [...(route.id ?? []), ...(person ? ["email"] : []), ...ID_KEYS];
  const first = (places: Record<string, unknown>[], names: string[], read: (value: unknown) => string) => {
    for (const place of places) for (const name of names) { const found = read(place[name]); if (found) return found; }
    return "";
  };
  const recordId = first([body, ...inside, Object.fromEntries(query)], [...keys, "project"], (value) => idOf(value, person));
  const recordName = route.title ? first([body, ...inside, plain(body.expectedValues) ? body.expectedValues : {}], TITLE_KEYS, titleOf) : "";

  const fields = new Set<string>(), given = new Set([...keys, "project"]);
  for (const [key, value] of Object.entries(body)) {
    const names = HOLDERS.has(key) && plain(value) ? Object.keys(value) : [key];
    for (const name of names) if (fieldName(name) && !PLUMBING.test(name) && !given.has(name)) fields.add(name);
  }
  return { action, recordId, recordName, fields: [...fields].slice(0, 40) };
}

/** An address as it may be kept: never its query, and a long code inside it (a link's token) is taken out. */
export const pathOf = (path: string) => path.split("/").map((part) => (secretShaped(part) || part.includes("@") || part.includes("%40") ? "…" : part)).join("/").slice(0, 160);
