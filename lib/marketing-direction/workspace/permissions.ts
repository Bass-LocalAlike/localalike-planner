// Who may do what in the workspace. Nobody has access until the Owner grants it; the Owner account always has everything.
// The most specific grant decides: component, dataset or media, then subsection, section, year, module.
export const LEVELS = ["hidden", "view", "edit", "approve", "manage"] as const;
export type Level = (typeof LEVELS)[number];
export const SCOPES = ["module", "year", "section", "component", "dataset", "media"] as const;
export type Scope = (typeof SCOPES)[number];
export type Grant = { id: string; who: string; role: string; level: Level; sensitive: boolean; scope: Scope; target: string; note: string; createdAt: string; createdBy: string };
export type Role = { name: string; level: Level; sensitive: boolean; about: string };
export const ROLES: Role[] = [
  { name: "Administrator", level: "manage", sensitive: true, about: "Structure, access and years, including financial figures" },
  { name: "Head of Marketing", level: "approve", sensitive: true, about: "Edits and approves, including financial figures" },
  { name: "Marketing Manager", level: "edit", sensitive: false, about: "Edits content; no financial figures" },
  { name: "Content Editor", level: "edit", sensitive: false, about: "Edits the sections given" },
  { name: "Designer", level: "edit", sensitive: false, about: "Edits brand and creative sections" },
  { name: "Analyst", level: "view", sensitive: true, about: "Reads everything, including financial figures" },
  { name: "Finance", level: "edit", sensitive: true, about: "Edits budgets and results" },
  { name: "Viewer", level: "view", sensitive: false, about: "Reads content without financial figures" },
  { name: "AI Agent", level: "view", sensitive: false, about: "Reads approved direction only and never writes" },
];
export type Actor = { email: string; owner: boolean; grants: Grant[] };
export type Right = { level: Level; sensitive: boolean; agent: boolean };
export type Where = { year?: number; sections?: string[]; component?: string; dataset?: string; media?: string };
const NONE: Right = { level: "hidden", sensitive: false, agent: false };
/** `sections` runs from the subsection up to its parent. */
export function rightAt(a: Actor, w: Where): Right {
  if (a.owner) return { level: "manage", sensitive: true, agent: false };
  const path: [Scope, string][] = [];
  if (w.media) path.push(["media", w.media]);
  if (w.dataset) path.push(["dataset", w.dataset]);
  if (w.component) path.push(["component", w.component]);
  for (const s of w.sections || []) path.push(["section", s]);
  if (w.year) path.push(["year", String(w.year)]);
  path.push(["module", ""]);
  for (const [scope, target] of path) {
    const here = a.grants.filter((g) => g.scope === scope && (scope === "module" || g.target === target));
    if (!here.length) continue;
    if (here.some((g) => g.level === "hidden")) return NONE;
    const best = here.reduce((x, y) => (LEVELS.indexOf(y.level) > LEVELS.indexOf(x.level) ? y : x)), agent = here.some((g) => g.role === "AI Agent");
    return { level: agent && best.level !== "view" ? "view" : best.level, sensitive: here.some((g) => g.sensitive), agent };
  }
  return NONE;
}
export const can = (r: Right, need: Level, sensitive = false) => LEVELS.indexOf(r.level) >= LEVELS.indexOf(need) && (!sensitive || r.sensitive);
/** Whether any grant could show something, so the page knows whether to offer the workspace at all. */
export const anyAccess = (a: Actor) => a.owner || a.grants.some((g) => g.level !== "hidden");
