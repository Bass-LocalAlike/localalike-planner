// Cancelling content or a project cancels every task still open under it, inside the same database transaction as
// the status change: ordinary, approval and AI tasks alike. Either everything commits or nothing does; a retry with
// the same request ID returns the stored result. Finished, superseded and archived tasks keep their status, and
// tasks linked to other records are never touched. A cancelled project also cancels the open tasks of content under
// it (the content items keep their own status).
import {closedTask} from '../studio/workflow-order.mjs';
import {taskGroupFields} from './task-group.mjs';

const CANCELLED = /^cancell?ed$/i;
const KEPT = /^(superseded|archived)$/i;

/** True when this save puts an existing content record or project into Cancelled. */
export function cancelsParent(body) {
  if (!body?.id || !body.changes) return false;
  if (body.sheet === 'Planner') return CANCELLED.test(String(body.changes['Prior/Status'] ?? '').trim());
  if (body.sheet === 'Project') return CANCELLED.test(String(body.changes.Status ?? '').trim());
  return false;
}

/** True when the parent record is (already) Cancelled in this data. */
export function parentCancelled(data, sheet, id) {
  const table = data.tables?.[sheet], rows = table?.rows.filter((row) => row.id === id) || [];
  if (rows.length !== 1) return false;
  const status = String(rows[0].values[table.schema.headers.indexOf(sheet === 'Planner' ? 'Prior/Status' : 'Status')] || '').trim();
  return CANCELLED.test(status);
}

// Same rule as contentProjectId in lib/studio/project-scope.ts: a saved ID wins, older content resolves an exact
// unique project ID or name. Nothing is guessed.
function contentProject(data, row) {
  const t = data.tables.Planner, p = data.tables.Project;
  if (!t || !p) return '';
  const read = (table, r, name) => String(r.values[table.schema.headers.indexOf(name)] ?? '').trim();
  const saved = read(t, row, 'Preference ID');
  if (saved && !saved.startsWith('#')) return p.rows.filter((r) => r.id === saved).length === 1 ? saved : '';
  const label = read(t, row, 'Project');
  if (!label) return '';
  if (p.rows.filter((r) => r.id === label).length === 1) return label;
  const byName = p.rows.filter((r) => read(p, r, 'Project Name') === label);
  return byName.length === 1 ? byName[0].id : '';
}

/**
 * The task updates a cancellation needs. Throws (so nothing is saved) when the task data is unreadable, a linked
 * task ID is missing or duplicated, or the task table has no Cancelled status.
 */
export function cancellationPlan(data, { sheet, id }) {
  if (!['Planner', 'Project'].includes(sheet) || !id) throw Error('Choose a saved content record or project to cancel.');
  const parents = data.tables?.[sheet]?.rows.filter((row) => row.id === id) || [];
  if (parents.length !== 1) throw Error('The cancelled record is missing or duplicated. Refresh before cancelling.');
  // Legacy tour rows are historical aliases. Marketing cannot cancel Sales operations.
  if (sheet === 'Project' && /^join[ -]?tours?$/i.test(String(parents[0].values[data.tables.Project.schema.headers.indexOf('Project Type')] ?? '').trim()))
    return { status: 'Cancelled', contentIds: [], tasks: [] };
  const table = data.tables.Tracker;
  if (!table) throw Error('Task data is unavailable. Refresh before cancelling.');
  const read = (row, name) => String(row.values[table.schema.headers.indexOf(name)] ?? '');
  const content = sheet === 'Project' && data.tables.Planner
    ? [...new Set(data.tables.Planner.rows.filter((row) => row.id && data.tables.Planner.rows.filter((r) => r.id === row.id).length === 1 && contentProject(data, row) === id).map((row) => row.id))]
    : [];
  const owners = new Map([[(sheet === 'Planner' ? 'content' : 'project') + ':' + id, sheet === 'Planner' ? id : '']]);
  for (const c of content) owners.set('content:' + c, c);
  const linked = table.rows.filter((row) => owners.has(read(row, 'Related Record Type').trim().toLowerCase() + ':' + read(row, 'Content Reference / Planner Row').trim()));
  if (linked.some((row) => !row.id || table.rows.filter((other) => other.id === row.id).length !== 1)) throw Error('A linked task ID is missing or duplicated. Resolve it before cancelling.');
  const open = linked.filter((row) => !closedTask(read(row, 'Status')) && !KEPT.test(read(row, 'Status').trim()));
  const options = table.schema.fields?.find((field) => field.name === 'Status')?.options || [];
  const status = options.find((value) => CANCELLED.test(String(value).trim())) || (!options.length ? 'Cancelled' : '');
  if (open.length && !status) throw Error('The task status Cancelled is unavailable, so the linked tasks cannot be cancelled. Nothing was saved.');
  const contentIds = [...new Set(open.map((row) => owners.get(read(row, 'Related Record Type').trim().toLowerCase() + ':' + read(row, 'Content Reference / Planner Row').trim())).filter(Boolean))];
  return {
    status,
    contentIds,
    tasks: open.map((row) => ({ id: row.id, changes: { Status: status }, expectedValues: Object.fromEntries(taskGroupFields.map((name) => [name, read(row, name)])) })),
  };
}
