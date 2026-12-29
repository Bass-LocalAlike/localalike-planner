// Per-function project access for people who reach a project through a project grant
// (external Gmail/Workspace accounts and staff given one project). Pure: no storage, no I/O.
//
// The project scope decides WHICH records a person reaches; these levels decide WHAT they may do there.
// Everyone uses the same Studio editors. Nothing here creates a second, simplified editor.

export const FUNCTIONS = ["details", "team", "content", "tasks", "timeline", "partners", "documents", "history", "kpis", "budget", "finance"] as const;
export type ProjectFunction = (typeof FUNCTIONS)[number];
export type Level = "hide" | "view" | "edit";
export type Levels = Record<ProjectFunction, Level>;
export const LEVELS: Level[] = ["hide", "view", "edit"];

export const FUNCTION_LABELS: Record<ProjectFunction, string> = {
  details: "Project details", team: "Team", content: "Content", tasks: "Tasks", timeline: "Timeline",
  partners: "Partners", documents: "Documents", history: "History", kpis: "KPIs", budget: "Budget", finance: "Financial records",
};
/** Operational functions, then sensitive ones (grouped apart in Manage Access). */
export const OPERATIONAL: ProjectFunction[] = ["details", "team", "content", "tasks", "timeline", "partners", "documents", "history"];
export const SENSITIVE: ProjectFunction[] = ["kpis", "budget", "finance"];
/** Kept for older imports. */
export const FINANCIAL = SENSITIVE;
/** The highest level a project grant can hold. Sensitive data and History are never editable through a grant. */
export const MAX_LEVEL: Record<ProjectFunction, Level> = {
  details: "edit", team: "edit", content: "edit", tasks: "edit", timeline: "edit", partners: "edit", documents: "edit",
  history: "view", kpis: "view", budget: "view", finance: "view",
};

// Missing fields retain legacy rights. Approval alone never confers publishing privileges.
export type Authority={approve:boolean;publish:boolean;media?:boolean;destinations?:boolean;schedule?:boolean;configure?:boolean;creative?:boolean;automatic?:boolean;cancel?:boolean};
export const NO_AUTHORITY:Authority={approve:false,publish:false};
export const AUTHORITY_LABELS:Record<keyof Authority,{label:string;detail:string}>={
 media:{label:"Manage artwork and media",detail:"Upload, replace and reorder photos or video."},
 destinations:{label:"Manage captions and destinations",detail:"Edit copy and choose connected accounts."},
 schedule:{label:"Schedule and reschedule",detail:"Set a future posting time, even while work is pending."},
 configure:{label:"Configure automatic publishing",detail:"Choose automatic posting and confirm usage rights."},
 creative:{label:"Approve creative assets",detail:"Approve the current artwork and order."},
 approve:{label:"Approve final content",detail:"Sign off on the caption and destination."},
 automatic:{label:"Authorize scheduled automatic publishing",detail:"Allow the service to post at the approved future time."},
 publish:{label:"Publish immediately",detail:"Start or retry a manual post."},
 cancel:{label:"Cancel scheduled publishing",detail:"Stop a queued publication."},
};
export const authorityKeys=Object.keys(AUTHORITY_LABELS) as (keyof Authority)[];
export function cleanAuthority(raw:unknown):Authority{
 const a=(raw&&typeof raw==="object"?raw:{}) as Record<string,unknown>;
 const result:Authority={approve:a.approve===true,publish:a.publish===true};
 for(const key of authorityKeys)if(key in a)result[key]=a[key]===true;
 return result;
}
export function effectiveAuthority(raw:Authority):Required<Authority>{
 const a=cleanAuthority(raw);
 return {...a,media:a.media??true,destinations:a.destinations??true,schedule:a.schedule??true,configure:a.configure??false,creative:a.creative??a.approve,automatic:a.automatic??a.publish,cancel:a.cancel??a.publish};
}
/** What Content Edit includes. One contract for every editor entry point; documented in PROJECT-FUNCTION-ACCESS.md. */
export const CONTENT_EDIT_INCLUDES = [
  "Create, duplicate and edit content",
  "Upload, reorder and replace media",
  "Creative destinations and captions",
  "Choose approved social accounts",
  "Schedule and reschedule",
  "Manual or auto-post settings",
  "Production tasks for this content",
  "Request approval",
];

const rank = (l: Level) => LEVELS.indexOf(l);
export function clamp(levels: Partial<Record<string, unknown>>): Levels {
  return Object.fromEntries(
    FUNCTIONS.map((f) => {
      const raw = levels[f];
      const level: Level = raw === "edit" || raw === "view" || raw === "hide" ? raw : "hide";
      return [f, rank(level) > rank(MAX_LEVEL[f]) ? MAX_LEVEL[f] : level];
    }),
  ) as Levels;
}
const all = (level: Level, over: Partial<Levels> = {}): Levels =>
  clamp({ ...(Object.fromEntries(FUNCTIONS.map((f) => [f, level])) as Levels), kpis: "hide", budget: "hide", finance: "hide", ...over });

export const PRESETS = {
  project_manager: { label: "Project Manager", summary: "Edits all project work. Sees KPIs and budget.", levels: all("edit", { kpis: "view", budget: "view" }), authority: NO_AUTHORITY },
  project_editor: { label: "Project Editor", summary: "Edits all project work. No KPIs, budget or financial records.", levels: all("edit"), authority: NO_AUTHORITY },
  project_marketing: {
    label: "Project's Marketing",
    summary: "Edits project work, approves artwork and content, schedules posts, publishes immediately and cancels pending posts. No financial, KPI or account management access.",
    levels: all("edit"),
    authority: {media:true,destinations:true,schedule:true,configure:true,creative:true,approve:true,automatic:true,publish:true,cancel:true},
  },
  content_editor: { label: "Content Editor", summary: "Creates and schedules content and its tasks. Views the rest.", levels: all("view", { content: "edit", tasks: "edit" }), authority: NO_AUTHORITY },
  content_publisher: { label: "Content Editor & Publisher", summary: "Content Editor who can also approve and publish this project's content.", levels: all("view", { content: "edit", tasks: "edit" }), authority: { approve: true, publish: true } },
  task_editor: { label: "Task Editor", summary: "Manages project tasks. Views content and project details.", levels: all("view", { tasks: "edit" }), authority: NO_AUTHORITY },
  contributor: { label: "Contributor", summary: "Adds documents and updates tasks. Views the rest.", levels: all("view", { tasks: "edit", documents: "edit" }), authority: NO_AUTHORITY },
  viewer: { label: "Viewer", summary: "Read only. No KPIs, budget or financial records.", levels: all("view"), authority: NO_AUTHORITY },
  finance_reviewer: { label: "Finance & KPI Reviewer", summary: "Views project details, KPIs, budget and financial records.", levels: all("hide", { details: "view", history: "view", kpis: "view", budget: "view", finance: "view" }), authority: NO_AUTHORITY },
} as const satisfies Record<string, { label: string; summary: string; levels: Levels; authority: Authority }>;
export type PresetId = keyof typeof PRESETS | "custom";
export const PRESET_IDS = [...Object.keys(PRESETS), "custom"] as PresetId[];
export const presetLabel = (id: PresetId) => (id === "custom" ? "Custom" : PRESETS[id].label);

/** A newly added person starts as a Content Editor for the length of the project. */
export const DEFAULT_PRESET: PresetId = "content_editor";
/** Project grants made before per-function access keep exactly what they could do then. */
export const LEGACY_PRESET = "project_editor" as const;
export const NO_ACCESS = clamp({});

export function presetFor(levels: Levels, authority: Authority = NO_AUTHORITY): PresetId {
  const hit = (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find(
    (id) => FUNCTIONS.every((f) => PRESETS[id].levels[f] === levels[f]) && authorityKeys.every(k=>effectiveAuthority(PRESETS[id].authority)[k]===effectiveAuthority(authority)[k]),
  );
  return hit || "custom";
}
export const canSee = (levels: Levels | null | undefined, f: ProjectFunction) => !!levels && levels[f] !== "hide";
export const canChange = (levels: Levels | null | undefined, f: ProjectFunction) => !!levels && levels[f] === "edit";
export const anyAccess = (levels: Levels) => FUNCTIONS.some((f) => levels[f] !== "hide");

/** Which function a stored record belongs to. */
export const SOURCE_FUNCTION = { Project: "details", Planner: "content", Tracker: "tasks" } as const satisfies Record<string, ProjectFunction>;

// ---- Access duration -------------------------------------------------------------------------------------
export type Duration = "project" | "none" | "date";
export const DURATION_LABELS: Record<Duration, string> = { project: "Until project ends", none: "No expiry", date: "Custom date" };
/** The end of a Bangkok calendar day, as an instant. */
export function endOfDay(date: string) {
  const at = new Date(date.slice(0, 10) + "T23:59:59+07:00");
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
/** The instant access stops: a fixed date, the project's end date, or never. */
export function effectiveExpiry(duration: Duration, expiresAt: string | null, projectEnd?: string | null) {
  if (duration === "date") return expiresAt;
  if (duration === "project") return projectEnd && /^\d{4}-\d{2}-\d{2}/.test(projectEnd) ? endOfDay(projectEnd) : null;
  return null;
}
export function expired(expiresAt: string | null | undefined, now = Date.now()) {
  return !!expiresAt && Date.parse(expiresAt) <= now;
}
/** Accepts an ISO date (end of that day, Bangkok) or empty for no expiry. */
export function normalizeExpiry(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw Error("Choose an expiry date or no expiration.");
  const at = endOfDay(raw);
  if (!at) throw Error("Choose an expiry date or no expiration.");
  return at;
}
export function cleanDuration(raw: unknown, expiresAt: string | null): Duration {
  return raw === "project" || raw === "none" || raw === "date" ? raw : expiresAt ? "date" : "none";
}

// ---- Plain-language summaries --------------------------------------------------------------------------
export type Access = { levels: Levels; authority: Authority };
export function describeChange(before: Access | Levels | null, after: Access | Levels | null) {
  const norm = (a: Access | Levels | null): Access | null => (!a ? null : "levels" in a ? (a as Access) : { levels: a as Levels, authority: NO_AUTHORITY });
  const b = norm(before), a = norm(after);
  if (!b && a) return ["Access added: " + presetLabel(presetFor(a.levels, a.authority)) + " (" + summary(a.levels) + ")" + authorityText(a.authority)];
  if (b && !a) return ["Access removed"];
  if (!b || !a) return [];
  const lines = FUNCTIONS.filter((f) => b.levels[f] !== a.levels[f]).map((f) => `${FUNCTION_LABELS[f]}: ${b.levels[f]} → ${a.levels[f]}`);
  for (const k of authorityKeys)
    if (effectiveAuthority(b.authority)[k] !== effectiveAuthority(a.authority)[k]) lines.push(`${AUTHORITY_LABELS[k].label}: ${effectiveAuthority(b.authority)[k] ? "on" : "off"} → ${effectiveAuthority(a.authority)[k] ? "on" : "off"}`);
  return lines;
}
const authorityText = (a: Authority) => authorityKeys.filter(k=>a[k]).map(k=>" · "+AUTHORITY_LABELS[k].label).join("");
export function summary(levels: Levels) {
  const by = (l: Level) => FUNCTIONS.filter((f) => levels[f] === l).map((f) => FUNCTION_LABELS[f]);
  return [
    by("edit").length && "edit " + by("edit").join(", "),
    by("view").length && "view " + by("view").join(", "),
    by("hide").length && "hidden " + by("hide").join(", "),
  ].filter(Boolean).join("; ");
}
/** Fields stored on project and content records that carry money or performance results. */
export const BUDGET_FIELD = /budget|cost|spend|expense|invoice|revenue|price|amount|thb|satang|฿/i;
export const KPI_FIELD = /kpi|target|actual result|result|metric|reach|impression|engagement|roi|conversion|performance/i;
