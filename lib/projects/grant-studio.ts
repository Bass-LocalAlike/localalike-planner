import "server-only";
// Project-scoped Studio for project grant holders (external Google accounts and staff given one project).
// The same /api/studio routes, the same dataset shape and the same editors as the Marketing team:
// the project decides which records are returned; the person's levels decide what they may change.
import { directProjects, getProjectScope } from "@/lib/access";
import { projectGrant, listCollaborators, type Grant } from "./function-access-store";
import { BUDGET_FIELD, KPI_FIELD, canChange, canSee, type Levels } from "./function-access";
import { contentProjectId, scopeProject, taskProjectId } from "@/lib/studio/project-scope";
import { entries, value, type Dataset, type Source } from "@/lib/studio/model";

export type ProjectGrantContext = { project: string; grant: Grant };

/** The live, non-expired grant for this person and project, or null. */
export async function grantFor(email: string, project: string | null | undefined): Promise<ProjectGrantContext | null> {
  if (!project || !/^PRJ[\w-]+$/.test(project)) return null;
  if (!(await directProjects(email)).includes(project)) return null;
  const grant = await projectGrant(email, project);
  if (!grant || grant.expired || !Object.values(grant.levels).some((l) => l !== "hide")) return null;
  return { project, grant };
}

/** Fields a grant may never change, whatever its levels. */
const LOCKED: Record<string, string[]> = {
  Project: ["Project ID", "Project Type"],
  Planner: ["ID"],
  Tracker: ["Task ID"],
};
/** Content may move toward posting only with delegated publishing authority. */
export const POSTED = /^(posted|published)$/i;

export function sensitiveField(name: string, levels: Levels) {
  if (/ads status/i.test(name)) return false;
  return (levels.budget === "hide" && BUDGET_FIELD.test(name)) || (levels.kpis === "hide" && KPI_FIELD.test(name));
}
/**
 * Budget- and KPI-named columns a grant holder may not change: every one of them unless that function's own level is edit.
 * A grant never holds budget or KPI edit (MAX_LEVEL caps both at view), so in practice these columns are always read only:
 * shown at view, blanked at hide (sensitiveField), and never writable because Details, Content or Tasks is edit.
 */
export function lockedSensitiveField(name: string, levels: Levels) {
  if (/ads status/i.test(name)) return false;
  return (levels.budget !== "edit" && BUDGET_FIELD.test(name)) || (levels.kpis !== "edit" && KPI_FIELD.test(name));
}

/**
 * Narrows a full Studio dataset to one project and one person's levels.
 * Hidden functions disappear; sensitive values are blanked and locked; dropdowns cannot point elsewhere.
 */
export function grantDataset(full: Dataset, ctx: ProjectGrantContext, assignees?: string[]): Dataset {
  const { levels } = ctx.grant;
  const data = scopeProject(full, ctx.project, "Projects");
  const tables = { ...data.tables };
  if (!canSee(levels, "content")) delete tables.Planner;
  if (!canSee(levels, "tasks")) delete tables.Tracker;
  for (const name of Object.keys(tables)) if (!["Project", "Planner", "Tracker"].includes(name)) delete tables[name as Source];
  const projectName = (() => { const t = tables.Project, row = t?.rows[0]; return t && row ? value(t, row, "Project Name") : ""; })();
  for (const [source, t] of Object.entries(tables) as [Source, NonNullable<Dataset["tables"][Source]>][]) {
    const fn = source === "Project" ? "details" : source === "Planner" ? "content" : "tasks";
    const hiddenDetails = source === "Project" && levels.details === "hide";
    const blank = t.schema.headers.map((h) => sensitiveField(h, levels) || (hiddenDetails && !["Project ID", "Project Name", "Project Type", "Start Date", "End Date"].includes(h)));
    tables[source] = {
      ...t,
      schema: {
        ...t.schema,
        fields: t.schema.fields.map((f, i) => {
          const locked = blank[i] || LOCKED[source]?.includes(f.name) || lockedSensitiveField(f.name, levels);
          const options = f.name === "Project" ? [projectName] : f.name === "Preference ID" ? [ctx.project] : /assigned to/i.test(f.name) && assignees ? assignees : f.options;
          return { ...f, options, editable: !!f.editable && !locked && canChange(levels, fn) };
        }),
      },
      rows: t.rows.map((r) => ({ ...r, values: r.values.map((v, i) => (blank[i] ? "" : v)), rawDates: r.rawDates && Object.fromEntries(Object.entries(r.rawDates).filter(([k]) => !blank[t.schema.headers.indexOf(k)])) })),
    };
  }
  const edit = (f: "details" | "content" | "tasks") => canChange(levels, f);
  return {
    ...data,
    tables,
    permissions: { Project: { view: true, edit: edit("details") }, Planner: { view: canSee(levels, "content"), edit: edit("content") }, Tracker: { view: canSee(levels, "tasks"), edit: edit("tasks") } },
    categoryPermissions: { Projects: { view: true, edit: edit("details") }, Content: { view: canSee(levels, "content"), edit: edit("content") }, Tasks: { view: canSee(levels, "tasks"), edit: edit("tasks") } },
    projectGrant: { project: ctx.project, levels, authority: ctx.grant.authority, preset: ctx.grant.preset, expiresAt: ctx.grant.expiresAt },
  } as Dataset;
}

/** Names of people who may be assigned work in this project: its collaborators who appear in the team directory. */
export async function projectAssignees(project: string, directory: Array<{ name: string; email: string }>, current: string[] = []) {
  const { collaborators } = await listCollaborators(project);
  const allowed = new Set(collaborators.map((c) => c.email.toLowerCase()));
  return [...new Set([...directory.filter((p) => allowed.has(p.email.toLowerCase())).map((p) => p.name), ...current.filter(Boolean)])].sort();
}

/** Which project a stored record belongs to ('' when none or ambiguous). */
export function recordProject(full: Dataset, source: Source, id: string): string {
  const t = full.tables[source];
  const rows = t?.rows.filter((r) => r.id === id) || [];
  if (rows.length !== 1) return "";
  if (source === "Project") return id;
  if (source === "Planner") return contentProjectId(full, rows[0]);
  const entry = entries(full).find((e) => e.source === "Tracker" && e.record.id === id);
  return entry ? taskProjectId(full, entry) : "";
}

/** The project a new record would belong to, from the values being saved. */
export function newRecordProject(full: Dataset, source: Source, changes: Record<string, unknown>): string {
  if (source === "Planner") {
    const saved = String(changes["Preference ID"] || "").trim();
    if (saved) return saved;
    const label = String(changes.Project || "").trim(), p = full.tables.Project;
    if (!label || !p) return "";
    const hits = p.rows.filter((r) => r.id === label || value(p, r, "Project Name").trim() === label);
    return hits.length === 1 ? hits[0].id : "";
  }
  if (source === "Tracker") {
    const type = String(changes["Related Record Type"] || "").trim(), ref = String(changes["Content Reference / Planner Row"] || "").trim();
    if (type === "Project") return ref;
    if (type === "Content") return recordProject(full, "Planner", ref);
  }
  return "";
}

export class GrantRefusal extends Error {}
/**
 * Checks one Studio write by a grant holder. Throws GrantRefusal with a plain reason when refused.
 * Returns the changes to save (project name filled in for new content).
 */
export function checkGrantWrite(full: Dataset, ctx: ProjectGrantContext, body: { sheet: Source; id?: string; changes?: Record<string, unknown>; intent?: string; taskGroup?: unknown; order?: unknown }) {
  const { levels, authority } = ctx.grant;
  const fn = body.sheet === "Project" ? "details" : body.sheet === "Planner" ? "content" : body.sheet === "Tracker" ? "tasks" : null;
  if (!fn) throw new GrantRefusal("This record type is not part of your project access.");
  if (!canChange(levels, fn)) throw new GrantRefusal("Your access to this part of the project is view only.");
  if (body.sheet === "Project" && !body.id) throw new GrantRefusal("Project collaborators cannot create projects.");
  const changes = { ...(body.changes || {}) };
  const owner = body.id ? recordProject(full, body.sheet, body.id) : newRecordProject(full, body.sheet, changes);
  if (owner !== ctx.project) throw new GrantRefusal("You can only work on records in your assigned project.");
  const table = full.tables[body.sheet];
  for (const key of Object.keys(changes)) {
    if (sensitiveField(key, levels)) throw new GrantRefusal(key + " is not part of your project access.");
    if (lockedSensitiveField(key, levels)) throw new GrantRefusal(key + " is view only in project access: budget and KPI fields are changed by the Local Alike team.");
    if (body.id && LOCKED[body.sheet]?.includes(key)) throw new GrantRefusal(key + " cannot be changed from project access.");
    if (table && !table.schema.headers.includes(key)) throw new GrantRefusal("Unknown field " + key + ".");
    if (typeof changes[key] === "string" && String(changes[key]).trim().startsWith("=")) throw new GrantRefusal("Values cannot start with =.");
  }
  if (body.sheet === "Tracker" && (changes["Related Record Type"] !== undefined || changes["Content Reference / Planner Row"] !== undefined)) {
    const next = { ...Object.fromEntries((body.id && table ? (() => { const row = table.rows.find((r) => r.id === body.id); return row ? [["Related Record Type", value(table, row, "Related Record Type")], ["Content Reference / Planner Row", value(table, row, "Content Reference / Planner Row")]] : []; })() : [])), ...changes };
    if (newRecordProject(full, "Tracker", next) !== ctx.project) throw new GrantRefusal("Tasks can only link to this project or its content.");
  }
  if (body.sheet === "Planner" && body.id && (changes["Preference ID"] !== undefined || changes.Project !== undefined)) {
    const row = table?.rows.find((r) => r.id === body.id);
    const merged = { "Preference ID": changes["Preference ID"] ?? (row && table ? value(table, row, "Preference ID") : ""), Project: changes.Project ?? (row && table ? value(table, row, "Project") : "") };
    if (newRecordProject(full, "Planner", merged) !== ctx.project) throw new GrantRefusal("Content stays in your assigned project.");
  }
  if (body.sheet === "Planner") {
    if(authority.schedule===false&&"Publish Date" in changes)throw new GrantRefusal("Scheduling is not assigned.");
    if(authority.destinations===false&&["Caption","Platform","Final URL"].some(k=>k in changes))throw new GrantRefusal("Destination editing is not assigned.");
    if (!body.id) {
      const p = full.tables.Project, row = p?.rows.find((r) => r.id === ctx.project);
      changes["Preference ID"] = ctx.project;
      if (p && row && full.tables.Planner?.schema.headers.includes("Project")) changes.Project = value(p, row, "Project Name");
    }
    const posting = body.intent === "markPosted" || body.intent === "markPostedWithTasks" || POSTED.test(String(changes["Prior/Status"] || "").trim());
    if (posting && !authority.publish) throw new GrantRefusal("Marking content as posted needs publishing authority for this project.");
  }
  return changes;
}

type WriteBody = { sheet: Source; id?: string; changes?: Record<string, unknown>; intent?: string; taskGroup?: { expected?: Array<{ id: string }> }; order?: { ids?: string[] }; externalAssignment?: boolean };
/**
 * Decides whether a Studio write is made through a project grant.
 * null: not a grant write (ordinary page permissions apply). Otherwise the grant context, with body.changes checked and completed.
 */
export async function grantWrite(email: string, body: WriteBody, loadFull: () => Promise<Dataset>, directory?: () => Promise<Array<{ name: string; email: string }>>) {
  if (!["Project", "Planner", "Tracker"].includes(body.sheet)) return null;
  const grants = await directProjects(email);
  if (!grants.length) return null;
  const full = await loadFull();
  let project = body.id ? recordProject(full, body.sheet, body.id) : newRecordProject(full, body.sheet, body.changes || {});
  // New content saved with the Project field still empty: a person working in exactly one project means that project.
  // (Without this the write fell through to ordinary page permissions and was refused as "check your access".)
  // Only for accounts limited to their projects: staff with wider access keep choosing (or leaving out) a project.
  if (!project && !body.id && body.sheet === "Planner" && grants.length === 1 && (await getProjectScope(email)) !== null) {
    project = grants[0];
    body.changes = { ...(body.changes || {}), "Preference ID": project };
  }
  const ctx = await grantFor(email, project);
  if (!ctx) return null;
  if (body.externalAssignment) throw new GrantRefusal("Assigning work outside the project is not part of project access.");
  body.changes = checkGrantWrite(full, ctx, body);
  const linked = [...(body.order?.ids || []), ...(body.taskGroup?.expected || []).map((e) => e.id)];
  if (linked.some((id) => recordProject(full, "Tracker", id) !== ctx.project)) throw new GrantRefusal("You can only change tasks in your assigned project.");
  const assignee = body.changes["Assigned To"];
  if (typeof assignee === "string" && assignee.trim() && directory) {
    const t = full.tables[body.sheet], row = body.id ? t?.rows.find((r) => r.id === body.id) : undefined;
    const allowed = await projectAssignees(ctx.project, await directory(), row && t ? [value(t, row, "Assigned To")] : []);
    for (const name of assignee.split(/\s*,\s*/).filter(Boolean)) if (!allowed.includes(name)) throw new GrantRefusal(name + " is not a collaborator on this project.");
  }
  return ctx;
}
