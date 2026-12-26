// Cancelling content or a project cancels every task still open under it: ordinary, approval and AI tasks alike.
// Synthetic data only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const mocks = {};
const load = (file) => {
  const src = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => (n in mocks ? mocks[n] : require(n))); return m.exports;
};
(async () => {
  mocks['../marketing/cancel-plan.mjs'] = await import('../lib/marketing/cancel-plan.mjs');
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

  // After the save: approval steps and the publishing queue are settled for the record and every content item whose
  // tasks changed. Failures are returned (never swallowed) and the rest still run.
  const seen = [];
  const run = (fail = '') => ({
    approvals: async (sheet, id) => { seen.push('approvals:' + sheet + ':' + id); if (id === fail) throw Error('D1 busy'); },
    hasPlans: async (id) => id === 'C1',
    plans: async (id) => { seen.push('plans:' + id); },
  });
  let settled = await cc.settleCancellation('Project', 'P1', ['C1', 'C2', 'C1'], run());
  assert.deepEqual(settled, { settled: ['P1', 'C1', 'C2'], failed: [] });
  assert.deepEqual(seen, ['approvals:Project:P1', 'plans:C1', 'approvals:Planner:C1', 'approvals:Planner:C2'], 'plans only where planned; each record once');
  seen.length = 0;
  settled = await cc.settleCancellation('Planner', 'M1', ['M1'], run('M1'));
  assert.deepEqual(settled.failed, [{ id: 'M1', error: 'D1 busy' }]);
  assert.deepEqual(seen, ['approvals:Planner:M1'], 'content itself checked once');

  // Dry run: cancelled items with open work need repair; clean ones are counted as clean (a screen showing them open
  // is stale); the project includes open tasks of content under it; overdue, AI and approval tasks are marked.
  const H2 = ['Task ID', 'Task Description', 'Status', 'Related Record Type', 'Content Reference / Planner Row', 'Workflow Stage', 'Sequence', 'Deadline', 'Assigned To'];
  const r2 = (id, status, type, ref, stage = '', deadline = '') => ({ id, values: [id, id + ' work', status, type, ref, stage, '1', deadline, 'Owner'] });
  const book2 = { tables: {
    Tracker: { schema: { headers: H2 }, rows: [
      r2('A1', 'Not Started', 'Content', 'M279', 'Caption', '2026-12-20'), r2('A2', 'In Progress', 'Content', 'M279', 'Review and approve', '2026-12-30'),
      r2('B1', 'Cancelled', 'Content', 'M300', 'Design', '2026-12-01'), r2('C1', 'Not Started', 'Content', 'M301', 'Design', '2026-12-01'),
      r2('P1T', 'Not Started', 'Project', 'P9', 'Plan'), r2('X1', 'Not Started', 'Content', 'M302'),
    ] },
    Planner: { schema: { headers: ['ID', 'Prior/Status', 'Topic / Campaign'] }, rows: [
      { id: 'M279', values: ['M279', 'Cancelled', 'The Quiet Side of Christmas'] }, { id: 'M300', values: ['M300', 'Canceled', 'Clean one'] },
      { id: 'M301', values: ['M301', 'Drafting', 'Under P9'] }, { id: 'M302', values: ['M302', 'Drafting', 'Live'] },
    ] },
    Project: { schema: { headers: ['Project ID', 'Status', 'Project Name'] }, rows: [{ id: 'P9', values: ['P9', 'Cancelled', 'Cancelled project'] }] },
  } };
  const legacy=structuredClone(book2);
  legacy.tables.Project.schema.headers.push('Project Type');
  legacy.tables.Project.rows[0].values.push('Join Tour');
  assert.equal(cc.cancelledReport(legacy,()=>'',[],[],()=>false,new Date()).some(i=>i.id==='P9'),false);
  assert.deepEqual(mocks['../marketing/cancel-plan.mjs'].cancellationPlan(legacy,{sheet:'Project',id:'P9'}).tasks,[]);
  assert.throws(()=>taskGroupPlan(legacy,{sheet:'Project',id:'P9',taskCompletionAllowed:true,taskGroup:{mode:'cancel'}}),/historical tour/);
  const items = cc.cancelledReport(book2, (row) => (row.id === 'M301' ? 'P9' : ''), [
    { task: 'A2', recordType: 'Content', recordId: 'M279', state: 'active', title: 'Approve caption' },
    { task: 'Z', recordType: 'Content', recordId: 'M300', state: 'cancelled', title: 'Old' },
  ], [{ contentId: 'M279', status: 'ready' }, { contentId: 'M300', status: 'published' }], (id) => id === 'A1', new Date('2026-12-26T05:00:00Z'));
  const by = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.deepEqual(Object.keys(by).sort(), ['M279', 'M300', 'P9'], 'only cancelled parents; live content M302 is not listed');
  assert.deepEqual(by.M279.openTasks.map((t) => [t.id, t.overdue, t.ai, t.approval]), [['A1', true, true, false], ['A2', false, false, true]]);
  assert.deepEqual([by.M279.openApprovals.length, by.M279.pendingPublishing, by.M279.needsRepair], [1, 1, true]);
  assert.deepEqual([by.M300.openTasks.length, by.M300.openApprovals.length, by.M300.pendingPublishing, by.M300.needsRepair], [0, 0, 0, false], 'clean: any open display is a stale view');
  assert.deepEqual(by.P9.openTasks.map((t) => [t.id, t.content || '']), [['P1T', ''], ['C1', 'M301']]);
  assert.equal(by.P9.needsRepair, true);
  assert.throws(() => cc.cancelledReport({ tables: {} }, () => '', [], [], () => false), /Task data is unavailable/);
  // The route: the engine cancels the tasks inside the save; the route settles approvals and publishing afterwards
  // and reports anything unfinished. No separate after-save task write remains.
  const route = fs.readFileSync(path.join(__dirname, '../app/api/studio/route.ts'), 'utf8');
  assert.match(route, /if\(cancelsParent\(body\)[^\n]*settleCancellation\(body\.sheet/);
  assert.doesNotMatch(route, /cancelLinkedTasks|CascadeError/);
  assert.match(route, /cancelledContentIds/);
  assert.match(route, /s\.cancelWarning=/, 'unfinished follow-up checks are reported, never silent');
  const engine = fs.readFileSync(path.join(__dirname, '../lib/marketing/engine.mjs'), 'utf8');
  assert.ok(engine.indexOf("body.action==='v4.writeRecord'&&cancelsParent(body)") > 0 && engine.indexOf("body.action==='v4.writeRecord'&&cancelsParent(body)") < engine.lastIndexOf('executeContract(book,structuredClone(body),services)'), 'cancellation is handled before the plain record write');
  const editor = fs.readFileSync(path.join(__dirname, '../app/studio/record-editor.tsx'), 'utf8');
  // Both cancel paths (Cancel Content, and a project's Status set to Cancelled) name the open tasks first.
  assert.match(editor, /cancelled too<\/b>, including approval and AI tasks/);
  assert.match(editor, /<DialogDescription>The content and its history will remain\. Your edits will also be saved\.<\/DialogDescription><\/DialogHeader>\{cascadeList\}/);
  assert.match(editor, /if\(!cancelStatus&&!cascadeConfirmed\.current&&target\.record&&cancelsParent\(\{sheet:target\.source,id:target\.record\.id,changes\}\)&&cascadeRows\.length\)\{setCascadeConfirm\(true\);return;\}/);
  assert.match(editor, /Cancel it and \{cascadeRows\.length\} task/);
  assert.match(editor, /contentProjectId\(data,r\)===target\.record!\.id/, 'the project dialog counts tasks of content under it');
  // Cancel or Complete remaining tasks stays busy until the server confirms, then refreshes (no stale open tasks).
  const group = editor.slice(editor.indexOf('const saveGroup='), editor.indexOf('const finalDateName'));
  assert.ok(group.indexOf('await waitForSave(groupAction.requestId)') > 0 && group.indexOf('await waitForSave(groupAction.requestId)') < group.indexOf('await onSaved()'), 'refresh only after confirmation');
  assert.match(group, /job\?\.state==='failed'\|\|job\?\.state==='stopped'/);
  const queue = fs.readFileSync(path.join(__dirname, '../lib/save-queue.ts'), 'utf8');
  assert.match(queue, /cancelledTaskIds:result\.cancelledTaskIds/); assert.match(queue, /cancelWarning:result\.cancelWarning/);
  assert.match(queue, /updatedTaskIds:result\.updatedTaskIds,updatedTaskStatus:result\.updatedTaskStatus/);
  assert.match(queue, /\['updatedTaskIds','updatedTaskStatus'\]/, 'confirmed group results show at once');
  const provider = fs.readFileSync(path.join(__dirname, '../app/save-queue/provider.tsx'), 'utf8');
  assert.match(provider, /Cancelled, but some follow-up checks are still running/); assert.match(provider, /cancelled too/);
  assert.doesNotMatch(editor, /Linked tasks and KPI records keep their current state/);
  // The owner check: dry run is read-only, repair sends the exact reviewed task set.
  const check = fs.readFileSync(path.join(__dirname, '../app/api/studio/cancelled/route.ts'), 'utf8');
  assert.match(check, /getRole\(user\.email\)\) !== 'owner'/);
  assert.ok(!/action: 'v4\.(writeRecord|finishTaskGroup|cancelOpenLinkedTasks)'/.test(check.slice(check.indexOf('export async function GET'), check.indexOf('export async function POST'))), 'GET writes nothing');
  assert.match(check, /action: 'v4\.cancelOpenLinkedTasks', sheet: item\.sheet, id: item\.id, expectedTaskIds: item\.expectedTaskIds/);  console.log('cancel cascade: ok');
})().catch((e) => { console.error(e); process.exit(1); });
