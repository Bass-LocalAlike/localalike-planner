// AI work sent to a person for approval uses the shared approval step: same list, same buttons, same history.
// In-memory store and synthetic tasks only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (file, stubs = {}) => {
  const src = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => stubs[n] ?? require(n)); return m.exports;
};
const OWNER = 'lead@example.test', PREFIX = '[AI-WORKFORCE:v1]\n';
const db = new Map(), events = [];
const store = {
  approvalsFor: async (tasks) => tasks.map((t) => db.get(t)).filter(Boolean).map((a) => ({ ...a })),
  insertApproval: async (a) => { if (db.has(a.task)) return false; db.set(a.task, { ...a }); return true; },
  updateApproval: async (task, expected, patch) => { const a = db.get(task); if (!a || a.revision !== expected.revision || (expected.state && a.state !== expected.state)) return false; db.set(task, { ...a, ...patch, revision: a.revision + 1 }); return true; },
  addEvent: async (e) => { events.push(e); },
};
const sync = load('lib/approvals/ai-sync.ts', {
  '../access': { OWNER_EMAIL: OWNER },
  '../studio/model': { value: (t, row, name) => row.values[t.schema.headers.indexOf(name)] ?? '' },
  '../workforce/model': { decode: (raw) => JSON.parse(raw.slice(PREFIX.length)) },
  './store': store,
});
const headers = ['Task Description', 'Remarks', 'Related Record Type', 'Content Reference / Planner Row', 'Status'];
const assignment = (state, extra = {}) => ({ version: 1, profile: 'social', state, events: [{ action: 'assign', actor: 'planner@example.test', at: '2026-12-20T03:00:00Z', text: '' }], ...(state !== 'queued' ? { deliverable: { text: 'Five captions for the Trang launch', url: '', at: '2026-12-22T03:00:00Z', actor: 'social' } } : {}), ...extra });
const data = (state, status = 'In Progress', extra) => ({ tables: { Tracker: { schema: { headers }, rows: [
  { id: 'T-AI', values: ['Trang captions', PREFIX + JSON.stringify(assignment(state, extra)), 'Content', 'C1', status] },
  { id: 'T-PERSON', values: ['Photo edit', 'note', 'Content', 'C1', 'In Progress'] },
] } } });

(async () => {
  // 1. Submitted for review → one active step, approved by the Marketing Lead, requested on behalf of the assigner.
  let ai = await sync.syncAiApprovals(data('review'), undefined, '2026-12-22T04:00:00Z');
  assert.equal(ai.size, 1, 'only AI tasks are considered');
  let a = db.get('T-AI');
  assert.equal(a.state, 'active'); assert.equal(a.approver, OWNER); assert.equal(a.requester, 'planner@example.test');
  assert.equal(a.purpose, 'deliverable'); assert.equal(a.blocking, false); assert.equal(a.message, 'Five captions for the Trang launch');
  assert.match(a.title, /^Review Milo’s work · Trang captions$/);
  assert.equal(db.has('T-PERSON'), false, 'a person’s task never gets an AI step');
  await sync.syncAiApprovals(data('review'));
  assert.equal(events.filter((e) => e.kind === 'activated').length, 1, 'repeated reads add nothing');

  // 2. Sent back in AI Workforce → changes; resubmitted → review round 2 with the new summary.
  await sync.syncAiApprovals(data('revision'));
  assert.equal(db.get('T-AI').state, 'changes');
  await sync.syncAiApprovals(data('review'));
  a = db.get('T-AI'); assert.equal(a.state, 'active'); assert.equal(a.round, 2);
  assert.match(events.at(-1).summary, /review round 2/);

  // 3. A decision taken on the shared card is kept: the step does not flip back while the AI task catches up.
  db.set('T-AI', { ...db.get('T-AI'), state: 'approved', revision: db.get('T-AI').revision + 1 });
  await sync.syncAiApprovals(data('review'));
  assert.equal(db.get('T-AI').state, 'approved', 'an approved step never reopens on its own');
  // Approved in AI Workforce while the step is pending → approved with the workforce decision.
  db.set('T-AI', { ...db.get('T-AI'), state: 'active', revision: db.get('T-AI').revision + 1 });
  await sync.syncAiApprovals(data('approved', 'In Progress', { approvalDecision: { actor: OWNER, at: '2026-12-22T05:00:00Z' } }));
  a = db.get('T-AI'); assert.equal(a.state, 'approved'); assert.equal(a.decidedBy, OWNER);
  await sync.syncAiApprovals(data('revision'));
  assert.equal(db.get('T-AI').state, 'approved', 'decided steps keep their decision');

  // 4. Cancelling the AI task (for example when its content is cancelled) withdraws a pending step.
  db.clear(); await sync.syncAiApprovals(data('review')); await sync.syncAiApprovals(data('review', 'Cancelled'));
  assert.equal(db.get('T-AI').state, 'cancelled');
  assert.equal(sync.wantedState({ status: 'Done', assignment: { state: 'queued' } }), 'changes');

  // Wiring: the shared decide path goes through the AI workforce first; engine and feeds use the sync.
  const route = read('app/api/approvals/route.ts');
  assert.match(route, /const aiTask = aiTasks\(data\)\.get\(a\.task\)/);
  assert.match(route, /action: body\.decision === 'approve' \? 'approve' : 'revise', id: a\.task, expectedRemarks: aiTask\.raw/);
  assert.match(route, /if \(!saved\.ok\)/, 'a refusal from AI Workforce (owner only, blocking questions) stops the decision');
  assert.match(route, /This approval follows the AI task/, 'no reassign, resend or cancel on AI steps');
  const engine = read('lib/approvals/engine.ts');
  assert.match(engine, /await syncAiApprovals\(data, mine\)/);
  assert.match(engine, /\.filter\(\(a\) => !ai\.has\(a\.task\)\)/, 'timeline rules never reopen or close an AI step');
  assert.match(read('app/api/workforce/route.ts'), /syncAiApprovals\(await writeCall\(\{action:'v4\.studio',sheets:\['Tracker'\]\}\)/);
  const feeds = read('lib/work/requests-approvals.ts');
  assert.match(feeds, /filter\(i=>!stepped\.has\(i\.source\.id\)\)/, 'AI work is listed once, as its step');
  assert.match(read('lib/work/read.ts'), /reviews\[i\]\.key\.startsWith\('source-review:'\)&&ids\.has/);
  const card = read('app/studio/approval-step.tsx');
  assert.match(card, /canManage&&!approval\.ai&&/);
  assert.match(card, /Read the full work in AI Workforce/);
  assert.match(read('app/studio/task-kind.tsx'), /kind==='approval'&&row\?\.aiAgent/, 'AI approval cards keep the agent head');
  console.log('ai approvals: ok');
})().catch((e) => { console.error(e); process.exit(1); });
