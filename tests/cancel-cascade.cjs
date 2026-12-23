// Cancelling content or a project cancels every task still open under it: ordinary, approval and AI tasks alike.
// Synthetic data only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const load = (file) => {
  const src = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports;
};
(async () => {
  const cc = load('lib/studio/cancel-cascade.ts');
  const { taskGroupFields, taskGroupPlan } = await import('../lib/marketing/task-group.mjs');
  assert.deepEqual(cc.taskGroupFields, taskGroupFields, 'same compared fields as the group action');

  // Which saves cancel a parent.
  assert.equal(cc.cancelsParent({ sheet: 'Planner', id: 'M1', changes: { 'Prior/Status': 'Cancelled' } }), true);
  assert.equal(cc.cancelsParent({ sheet: 'Planner', id: 'M1', changes: { 'Prior/Status': 'Canceled' } }), true);
  assert.equal(cc.cancelsParent({ sheet: 'Project', id: 'P1', changes: { Status: 'Cancelled' } }), true);
  assert.equal(cc.cancelsParent({ sheet: 'Planner', changes: { 'Prior/Status': 'Cancelled' } }), false, 'new record');
  assert.equal(cc.cancelsParent({ sheet: 'Planner', id: 'M1', changes: { Caption: 'x' } }), false);
  assert.equal(cc.cancelsParent({ sheet: 'Tracker', id: 'T1', changes: { Status: 'Cancelled' } }), false, 'a task itself');

  // A content record with an ordinary task, an approval step, an AI task, a finished task and another record's task.
  const H = ['Task ID', 'Task Description', 'Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence'];
  const row = (id, status, ref, stage = '') => ({ id, values: [id, id + ' work', status, 'Content', ref, stage, '1'] });
  const book = {
    Tracker: { schema: { headers: H, fields: H.map((name) => ({ name, options: name === 'Status' ? ['Not Started', 'In Progress', 'Completed', 'Cancelled'] : undefined })) }, rows: [
      row('T1', 'In Progress', 'M1'), row('T2', 'Not Started', 'M1', 'Approval'), row('T3', 'Not Started', 'M1', 'AI · social'), row('T4', 'Completed', 'M1'), row('T5', 'Not Started', 'M2'),
    ] },
    Planner: { schema: { headers: ['ID', 'Prior/Status'] }, rows: [{ id: 'M1', values: ['M1', 'Cancelled'] }, { id: 'M2', values: ['M2', 'Scheduled'] }] },
  };
  const found = cc.openLinkedTasks(book.Tracker, 'Planner', 'M1');
  assert.deepEqual(found.open, ['T1', 'T2', 'T3'], 'approval and AI tasks are cancelled too; finished and other records are left');
  assert.equal(found.peers.length, 4);

  // Against the real group plan: every open task becomes Cancelled, nothing else is touched.
  const calls = [];
  const call = async (body) => {
    calls.push(body.action);
    if (body.action === 'v4.studio') return { tables: book };
    if (body.action === 'v4.finishTaskGroup') { const plan = taskGroupPlan({ tables: book }, body); return { ok: true, updatedTaskIds: plan.map((p) => (assert.equal(p.changes.Status, 'Cancelled'), p.id)) }; }
    throw Error('unexpected ' + body.action);
  };
  assert.deepEqual(await cc.cancelLinkedTasks(call, 'Planner', 'M1', { email: 'lead@example.test', name: 'Lead' }), ['T1', 'T2', 'T3']);
  assert.deepEqual(calls, ['v4.studio', 'v4.finishTaskGroup']);

  // Nothing open: no write at all.
  calls.length = 0; book.Tracker.rows = book.Tracker.rows.map((r) => (r.values[4] === 'M1' ? { ...r, values: r.values.map((v, i) => (i === 2 ? 'Cancelled' : v)) } : r));
  assert.deepEqual(await cc.cancelLinkedTasks(call, 'Planner', 'M1', { email: 'lead@example.test', name: 'Lead' }), []);
  assert.deepEqual(calls, ['v4.studio']);

  // The task set changed between read and write: one retry with a fresh read.
  let first = true; calls.length = 0; book.Tracker.rows.push(row('T6', 'Not Started', 'M1'));
  const racing = async (body) => { if (body.action === 'v4.finishTaskGroup' && first) { first = false; throw Error('Linked tasks changed. Refresh before continuing.'); } return call(body); };
  assert.deepEqual(await cc.cancelLinkedTasks(racing, 'Planner', 'M1', { email: 'lead@example.test', name: 'Lead' }), ['T6']);

  // A cancelled project also cancels the open tasks of content under it; the content keeps its status.
  const PH = H;
  const prow = (id, status, type, ref) => ({ id, values: [id, id + ' work', status, type, ref, '', '1'] });
  const pbook = {
    Tracker: { schema: { headers: PH, fields: book.Tracker.schema.fields }, rows: [
      prow('P-T1', 'In Progress', 'Project', 'P1'), prow('C-T1', 'Not Started', 'Content', 'C1'), prow('C-T2', 'Completed', 'Content', 'C1'),
      prow('C-T3', 'Not Started', 'Content', 'C2'), prow('X-T1', 'Not Started', 'Content', 'C9'),
    ] },
    Planner: { schema: { headers: ['ID', 'Prior/Status'] }, rows: [{ id: 'C1', values: ['C1', 'Scheduled'] }, { id: 'C2', values: ['C2', 'Draft'] }, { id: 'C9', values: ['C9', 'Draft'] }] },
    Project: { schema: { headers: ['Project ID', 'Status'] }, rows: [{ id: 'P1', values: ['P1', 'Cancelled'] }] },
  };
  const writes = [];
  let refuse = '';
  const pcall = async (body) => {
    if (body.action === 'v4.studio') return { tables: pbook };
    if (body.action === 'v4.finishTaskGroup') { if (body.id === refuse) throw Error('No permission'); writes.push(body.sheet + ':' + body.id); const plan = taskGroupPlan({ tables: pbook }, body); return { ok: true, updatedTaskIds: plan.map((p) => p.id) }; }
    throw Error('unexpected ' + body.action);
  };
  const under = () => ['C1', 'C2'];
  assert.deepEqual(await cc.cancelLinkedTasks(pcall, 'Project', 'P1', { email: 'lead@example.test', name: 'Lead' }, under), ['P-T1', 'C-T1', 'C-T3']);
  assert.deepEqual(writes, ['Project:P1', 'Planner:C1', 'Planner:C2'], 'content of another project (C9) is untouched');
  assert.deepEqual(await cc.cancelLinkedTasks(pcall, 'Project', 'P1', { email: 'lead@example.test', name: 'Lead' }), ['P-T1'], 'without a content resolver only the project’s own tasks');
  refuse = 'C2'; writes.length = 0;
  await assert.rejects(cc.cancelLinkedTasks(pcall, 'Project', 'P1', { email: 'lead@example.test', name: 'Lead' }, under), (e) => {
    assert.ok(e instanceof cc.CascadeError); assert.deepEqual(e.cancelled, ['P-T1', 'C-T1'], 'what was cancelled is still reported'); assert.match(e.message, /C2/); return true;
  });

  // The route runs it after a successful cancel save, and the dialogs say so.
  const route = fs.readFileSync(path.join(__dirname, '../app/api/studio/route.ts'), 'utf8');
  assert.match(route, /if\(cancelsParent\(body\)[^\n]*cancelLinkedTasks\(call/);
  assert.ok(route.indexOf('cancelLinkedTasks(call') < route.indexOf('await evaluateAfterWrite('), 'tasks are cancelled before approval steps are re-evaluated');
  const editor = fs.readFileSync(path.join(__dirname, '../app/studio/record-editor.tsx'), 'utf8');
  // Both cancel paths (Cancel Content, and a project's Status set to Cancelled) name the open tasks first.
  assert.match(editor, /cancelled too<\/b>, including approval and AI tasks/);
  assert.match(editor, /<DialogDescription>The content and its history will remain\. Your edits will also be saved\.<\/DialogDescription><\/DialogHeader>\{cascadeList\}/);
  assert.match(editor, /if\(!cancelStatus&&!cascadeConfirmed\.current&&target\.record&&cancelsParent\(\{sheet:target\.source,id:target\.record\.id,changes\}\)&&cascadeRows\.length\)\{setCascadeConfirm\(true\);return;\}/);
  assert.match(editor, /Cancel it and \{cascadeRows\.length\} task/);
  // The result is reported after the background save: how many were cancelled, or that some are still open.
  assert.match(editor, /contentProjectId\(data,r\)===target\.record!\.id/, 'the project dialog counts tasks of content under it');
  assert.match(route, /e instanceof CascadeError&&e\.cancelled\.length/, 'partial results are still reported');
  assert.match(route, /filter\(r=>contentProjectId\(d,r\)===body\.id\)/);
  const queue = fs.readFileSync(path.join(__dirname, '../lib/save-queue.ts'), 'utf8');
  assert.match(queue, /cancelledTaskIds:result\.cancelledTaskIds/); assert.match(queue, /cancelWarning:result\.cancelWarning/);
  const provider = fs.readFileSync(path.join(__dirname, '../app/save-queue/provider.tsx'), 'utf8');
  assert.match(provider, /Cancelled, but some tasks are still open/); assert.match(provider, /cancelled too/);
  assert.doesNotMatch(editor, /Linked tasks and KPI records keep their current state/);
  console.log('cancel cascade: ok');
})().catch((e) => { console.error(e); process.exit(1); });
