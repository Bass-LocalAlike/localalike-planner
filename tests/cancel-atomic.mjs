// Cancelling content or a project cancels its open linked tasks in the same transaction, from any entry point.
// Repair of already-cancelled records needs the exact task set from the dry run. Synthetic records only.
import assert from 'node:assert/strict';
import {fixture} from './task-cascade.mjs';
import {executeMarketingAction} from '../lib/marketing/engine.mjs';
import {cancellationPlan,cancelsParent,parentCancelled} from '../lib/marketing/cancel-plan.mjs';

const call = (state, body) => executeMarketingAction(state, body, {now: new Date('2026-12-26T12:00:00Z')});
const S = 11, STAGE = 3, TYPE = 6, REF = 1, REMARKS = 17;
const status = (out) => Object.fromEntries(out.state.Tracker.rows.map((r) => [r[0], r[S]]));

// Content M279 (under PRJ001) with an ordinary task, an AI task, an approval step, a finished one, a superseded one,
// a task of other content and the project's own task.
function contentFixture() {
  const s = fixture();
  s.Planner.rows.push(['2026-12-24', 'M279', '', 'Drafting', 'PRJ001', '', 'Instagram', 'Post', 'The quiet side', '', '', '', '', '', '', '', '', '', '', '', '']);
  s.Planner.rows.push(['2026-12-28', 'M280', '', 'Drafting', 'Example', '', 'Facebook', 'Post', 'Other content', '', '', '', '', '', '', '', '', '', '', '', '']);
  s.Planner.rows.push(['2026-12-29', 'M281', '', 'Drafting', 'Other', '', 'Facebook', 'Post', 'Other project', '', '', '', '', '', '', '', '', '', '', '', '']);
  const t = (id, n, ref, type, st, stage = '', remarks = '') => { const r = [...s.Tracker.rows[0]]; r[0] = id; r[2] = n; r[REF] = ref; r[TYPE] = type; r[S] = st; r[STAGE] = stage; r[REMARKS] = remarks; r[4] = 'Task ' + id; return r; };
  s.Tracker.rows = [
    t('T101', 1, 'M279', 'Content', 'In Progress', 'Copywriting'),
    t('T102', 2, 'M279', 'Content', 'Not Started', 'Caption draft', '[AI-AGENT:v1:social]'),
    t('T103', 3, 'M279', 'Content', 'Not Started', 'Review and approve'),
    t('T104', 4, 'M279', 'Content', 'Completed', 'Brief'),
    t('T105', 5, 'M279', 'Content', 'Superseded', 'Old draft'),
    t('T106', 1, 'M280', 'Content', 'Not Started', 'Design'),
    t('T107', 1, 'M281', 'Content', 'Not Started', 'Design'),
    t('T108', 1, 'PRJ001', 'Project', 'Not Started', 'Plan'),
    t('T109', 1, 'PRJ002', 'Project', 'In Progress', 'Plan'),
  ];
  return s;
}

// Which saves cancel a parent.
assert.equal(cancelsParent({sheet: 'Planner', id: 'M1', changes: {'Prior/Status': 'Cancelled'}}), true);
assert.equal(cancelsParent({sheet: 'Planner', id: 'M1', changes: {'Prior/Status': ' canceled '}}), true);
assert.equal(cancelsParent({sheet: 'Project', id: 'P1', changes: {Status: 'Cancelled'}}), true);
assert.equal(cancelsParent({sheet: 'Planner', changes: {'Prior/Status': 'Cancelled'}}), false, 'new record');
assert.equal(cancelsParent({sheet: 'Tracker', id: 'T1', changes: {Status: 'Cancelled'}}), false, 'a task itself');
assert.equal(cancelsParent({sheet: 'Planner', id: 'M1', changes: {Caption: 'x'}}), false);

// 1. Content cancelled: open ordinary, AI and approval tasks cancelled with it, atomically.
{
  const s = contentFixture(), before = JSON.stringify(s);
  const body = {action: 'v4.writeRecord', sheet: 'Planner', id: 'M279', changes: {'Prior/Status': 'Cancelled'}, expectedValues: {'Prior/Status': 'Drafting'}, requestId: 'cancel-content-0001', actorEmail: 'lead@example.test', actorName: 'Lead'};
  const out = call(s, body);
  assert.equal(JSON.stringify(s), before, 'input untouched');
  assert.equal(out.state.Planner.rows[0][3], 'Cancelled');
  assert.deepEqual(out.result.cancelledTaskIds, ['T101', 'T102', 'T103']);
  assert.equal(out.result.cancelledTaskStatus, 'Cancelled');
  assert.deepEqual(out.result.cancelledContentIds, ['M279']);
  assert.deepEqual(status(out), {T101: 'Cancelled', T102: 'Cancelled', T103: 'Cancelled', T104: 'Completed', T105: 'Superseded', T106: 'Not Started', T107: 'Not Started', T108: 'Not Started', T109: 'In Progress'}, 'finished, superseded, other content and project tasks untouched');
  assert.equal(out.state.Tracker.rows[1][REMARKS], '[AI-AGENT:v1:social]', 'AI history kept');
  // Idempotent: saving Cancelled again changes nothing more.
  const again = call(out.state, {...body, expectedValues: {'Prior/Status': 'Cancelled'}, requestId: 'cancel-content-0002'});
  assert.deepEqual(again.result.cancelledTaskIds, []);
  assert.deepEqual(status(again), status(out));
  // A stale save is refused whole: neither the content nor any task changes.
  assert.throws(() => call(s, {...body, expectedValues: {'Prior/Status': 'Scheduled'}}), /changed|Concurrent/);
}

// 2. A duplicated linked task ID refuses the whole cancellation (no partial save).
{
  const s = contentFixture(); s.Tracker.rows.push([...s.Tracker.rows[0]]);
  assert.throws(() => call(s, {action: 'v4.writeRecord', sheet: 'Planner', id: 'M279', changes: {'Prior/Status': 'Cancelled'}, expectedValues: {'Prior/Status': 'Drafting'}, requestId: 'cancel-dup-0001', actorEmail: 'lead@example.test'}), /duplicated/);
  assert.equal(s.Planner.rows[0][3], 'Drafting');
}

// 3. Project cancelled: its own tasks and the open tasks of content under it (by saved ID or exact name).
{
  const s = contentFixture();
  const out = call(s, {action: 'v4.writeRecord', sheet: 'Project', id: 'PRJ001', changes: {Status: 'Cancelled'}, expectedValues: {Status: 'Active'}, requestId: 'cancel-project-0001', actorEmail: 'lead@example.test'});
  assert.equal(out.state.Project.rows[0][7], 'Cancelled');
  assert.deepEqual(out.result.cancelledTaskIds.sort(), ['T101', 'T102', 'T103', 'T106', 'T108']);
  assert.deepEqual(out.result.cancelledContentIds.sort(), ['M279', 'M280']);
  assert.deepEqual([out.state.Planner.rows[0][3], out.state.Planner.rows[1][3]], ['Drafting', 'Drafting'], 'content keeps its status');
  assert.deepEqual([status(out).T107, status(out).T109, status(out).T104], ['Not Started', 'In Progress', 'Completed'], 'other project and finished work untouched');
}

// 4. Plan rules: no Cancelled status option refuses; nothing open means no updates.
{
  const H = ['Task ID', 'Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence'];
  const data = (options, st = 'Not Started') => ({tables: {
    Planner: {schema: {headers: ['ID', 'Prior/Status', 'Project', 'Preference ID']}, rows: [{id: 'M1', values: ['M1', 'Cancelled', '', '']}]},
    Tracker: {schema: {headers: H, fields: H.map((name) => ({name, options: name === 'Status' ? options : undefined}))}, rows: [{id: 'T1', values: ['T1', st, 'Content', 'M1', '', '1']}]},
  }});
  assert.throws(() => cancellationPlan(data(['Not Started', 'Completed']), {sheet: 'Planner', id: 'M1'}), /Cancelled is unavailable/);
  assert.deepEqual(cancellationPlan(data(['Not Started', 'Completed', 'Canceled']), {sheet: 'Planner', id: 'M1'}).tasks.map((t) => t.changes.Status), ['Canceled']);
  assert.deepEqual(cancellationPlan(data(['Not Started', 'Completed'], 'Completed'), {sheet: 'Planner', id: 'M1'}).tasks, [], 'nothing open: no Cancelled option needed');
  assert.equal(parentCancelled(data([]), 'Planner', 'M1'), true);
  assert.throws(() => cancellationPlan({tables: {Planner: data([]).tables.Planner}}, {sheet: 'Planner', id: 'M1'}), /Task data is unavailable/);
}

// 5. Repair: an already-cancelled record with open tasks, exact reviewed set only.
{
  const s = contentFixture(); s.Planner.rows[0][3] = 'Cancelled';
  const repair = {action: 'v4.cancelOpenLinkedTasks', sheet: 'Planner', id: 'M279', expectedTaskIds: ['T103', 'T101', 'T102'], requestId: 'repair-0001', actorEmail: 'owner@example.test'};
  const out = call(s, repair);
  assert.deepEqual(out.result.cancelledTaskIds, ['T101', 'T102', 'T103']);
  assert.deepEqual(out.state.Planner.rows.map((r) => [r[1], r[3], r[0]]), s.Planner.rows.map((r) => [r[1], r[3], r[0]]), 'parent status and date not rewritten');
  assert.equal(status(out).T104, 'Completed');
  assert.throws(() => call(s, {...repair, expectedTaskIds: ['T101', 'T102']}), /changed since the dry run/);
  assert.throws(() => call(contentFixture(), repair), /not Cancelled/);
  const twice = call(out.state, {...repair, expectedTaskIds: [], requestId: 'repair-0002'});
  assert.deepEqual(twice.result.cancelledTaskIds, [], 'repair is idempotent');
}

// 6. The explicit group action now reports the status it wrote (for the editor's immediate refresh).
{
  const s = contentFixture(); s.Planner.rows[0][3] = 'Cancelled';
  const H = s.Tracker.headers, read = (row, n) => String(row[H.indexOf(n)] || '');
  const peers = s.Tracker.rows.filter((r) => r[REF] === 'M279');
  const out = call(s, {action: 'v4.finishTaskGroup', sheet: 'Planner', id: 'M279', changes: {}, taskCompletionAllowed: true, actorEmail: 'owner@example.test', requestId: 'group-0001', taskGroup: {mode: 'cancel', expected: peers.map((r) => ({id: r[0], values: Object.fromEntries(['Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence'].map((n) => [n, read(r, n)]))}))}});
  assert.ok(['T101', 'T102', 'T103'].every((id) => out.result.updatedTaskIds.includes(id)) && !out.result.updatedTaskIds.includes('T104'));
  assert.equal(out.result.updatedTaskStatus, 'Cancelled');
}
console.log('PASS cancel atomic: content and project cancellation cancel open ordinary, AI and approval tasks in one transaction; finished, superseded and unrelated tasks kept; stale and duplicate saves refused whole; repair exact-set and idempotent');
