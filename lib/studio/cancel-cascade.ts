// Cancelling content or a project cancels every task still open under it: ordinary, approval and AI tasks alike.
// Reuses the explicit "cancel remaining tasks" group action (v4.finishTaskGroup), which checks the exact task set it read.
/** Same list as taskGroupFields in lib/marketing/task-group.mjs (tests/cancel-cascade.cjs keeps them equal). */
export const taskGroupFields = ['Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence'];

type Call = (body: Record<string, unknown>, attempts?: number) => Promise<unknown>;
type Table = { schema: { headers: string[] }; rows: Array<{ id: string; values: string[] }> };

const CANCELLED = /^cancell?ed$/i;
const CLOSED = /^(completed|done|cancell?ed|superseded|archived)$/i;

/** True when this save puts a content record or a project into Cancelled. */
export function cancelsParent(body: { sheet?: string; id?: string; changes?: Record<string, unknown> }) {
  if (!body.id || !body.changes) return false;
  if (body.sheet === 'Planner') return CANCELLED.test(String(body.changes['Prior/Status'] ?? '').trim());
  if (body.sheet === 'Project') return CANCELLED.test(String(body.changes.Status ?? '').trim());
  return false;
}

/** Open tasks linked directly to the record, with the values the group action compares. */
export function openLinkedTasks(tracker: Table | undefined, sheet: 'Planner' | 'Project', id: string) {
  if (!tracker) return { peers: [], open: [] as string[] };
  const at = (name: string) => tracker.schema.headers.indexOf(name);
  const read = (row: { values: string[] }, name: string) => String(row.values[at(name)] ?? '');
  const type = sheet === 'Planner' ? 'content' : 'project';
  const peers = tracker.rows
    .filter((row) => read(row, 'Related Record Type').trim().toLowerCase() === type && read(row, 'Content Reference / Planner Row').trim() === id)
    .map((row) => ({ id: row.id, values: Object.fromEntries(taskGroupFields.map((name: string) => [name, read(row, name)])) }));
  return { peers, open: peers.filter((p) => !CLOSED.test(String(p.values.Status || '').trim())).map((p) => p.id) };
}

type Book = { tables?: Record<string, Table> };
/** Thrown when some tasks could not be cancelled; `cancelled` holds the ones that were. */
export class CascadeError extends Error { constructor(message: string, readonly cancelled: string[]) { super(message); } }

/**
 * Cancels the remaining linked tasks of a record that was just cancelled. Retries once when the task set moved
 * between the read and the write. Returns the cancelled task IDs.
 * A cancelled project also cancels the open tasks of every content item under it (contentOf lists them);
 * the content items themselves keep their status.
 */
export async function cancelLinkedTasks(call: Call, sheet: 'Planner' | 'Project', id: string, actor: { email: string; name: string }, contentOf?: (data: Book) => string[]) {
  const own = await cancelGroup(call, sheet, id, actor);
  if (sheet !== 'Project' || !contentOf) return own;
  let data: Book;
  try { data = (await call({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'], currentUserEmail: actor.email })) as Book; }
  catch { throw new CascadeError('the tasks of content under this project could not be read', own); }
  const done = [...own], failed: string[] = [];
  for (const content of contentOf(data)) {
    if (!openLinkedTasks(data.tables?.Tracker, 'Planner', content).open.length) continue;
    try { done.push(...await cancelGroup(call, 'Planner', content, actor)); } catch { failed.push(content); }
  }
  if (failed.length) throw new CascadeError('the tasks of ' + failed.length + ' content item' + (failed.length === 1 ? '' : 's') + ' under this project (' + failed.join(', ') + ') are still open', done);
  return done;
}

async function cancelGroup(call: Call, sheet: 'Planner' | 'Project', id: string, actor: { email: string; name: string }) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const data = (await call({ action: 'v4.studio', sheets: ['Tracker', sheet], currentUserEmail: actor.email })) as { tables?: Record<string, Table> };
    const { peers, open } = openLinkedTasks(data.tables?.Tracker, sheet, id);
    if (!open.length) return [];
    try {
      const result = (await call({
        action: 'v4.finishTaskGroup', sheet, id, changes: {}, taskCompletionAllowed: true,
        taskGroup: { mode: 'cancel', expected: peers },
        actorEmail: actor.email, actorName: actor.name, requestId: 'cancel-cascade:' + sheet + ':' + id + ':' + Date.now(),
      }, 1)) as { updatedTaskIds?: string[] };
      return result.updatedTaskIds || open;
    } catch (error) {
      if (attempt || !/changed/i.test(String((error as Error)?.message))) throw error;
    }
  }
  return [];
}
