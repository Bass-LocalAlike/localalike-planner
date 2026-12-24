// Requests I sent and Approvals use the shared Studio layout: List view, completed hidden, nothing from the old pages lost.
// Synthetic data only (example.test addresses).
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (file, stubs = {}) => {
  const src = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => stubs[n] ?? require(n)); return m.exports;
};
const feeds = load('lib/work/requests-approvals.ts');
const ME = 'me@example.test', BOSS = 'boss@example.test';
const step = (task, state, approver, requester) => ({ task, recordType: 'Content', recordId: 'C1', title: 'Approve ' + task, approver, approverName: approver.split('@')[0], requester, requesterName: requester.split('@')[0], state, dueAt: '2026-12-24T03:00:00.000Z', activatedAt: null, createdAt: '2026-12-20T03:00:00.000Z' });
const approvals = [step('T1', 'active', ME, BOSS), step('T2', 'approved', ME, BOSS), step('T3', 'active', BOSS, ME), step('T4', 'rejected', BOSS, ME), step('T5', 'planned', ME, ME)];
const request = (id, state, done) => ({ id, state, origin: { receivingDepartment: 'sales', submittedBy: ME, representation: { kind: 'self' } }, brief: { outcome: 'Request ' + id, requestedDate: '2026-12-30' }, currentTask: done ? { status: 'Done', ownerEmail: BOSS } : undefined, execution: [], events: [] });
const loaders = {
  deadlineOf: task => task === 'T1' ? '2027-01-12' : undefined,
  approvals: async () => approvals,
  requests: async () => ({ requests: [request('R1', 'submitted'), request('R2', 'accepted', true), request('R3', 'draft')], nextCursor: null }),
  status: (r) => ({ label: r.state === 'submitted' ? 'Waiting for acceptance' : 'In progress' }),
  finished: (r) => r.currentTask?.status === 'Done',
  aiReviews: async () => [{ key: 'ai-review:T9', kind: 'work.approval', aiAgent: 'social', reviewProfile: 'social', title: 'Caption set', status: 'Needs your decision', department: 'marketing', owner: '', start: '', end: '', source: { system: 'Marketing', table: 'Tracker', id: 'T9', href: '/ai-workforce?task=T9' } }],
  companyApprovals: async () => { throw Error('down'); },
};
(async () => {
  const sent = await feeds.readRequestsOrApprovals('requests', ME, loaders);
  assert.deepEqual(sent.items.map((i) => i.key), ['request:R1', 'request:R2', 'approval:requester:T3', 'approval:requester:T4'], 'sent requests (no drafts) and approvals I asked others for');
  assert.equal(sent.items[0].source.href, '/my-requests?request=R1', 'a request opens its original detail');
  assert.equal(sent.items[1].status, 'Completed', 'a finished request is hidden by Hide completed');
  assert.equal(sent.items[2].status, 'Waiting for boss');
  assert.equal(sent.items[3].status, 'Rejected', 'a rejection stays open for the requester');
  const mine = await feeds.readRequestsOrApprovals('approvals', ME, loaders);
  assert.deepEqual(mine.items.map((i) => i.key), ['approval:approver:T1', 'approval:approver:T2', 'approval:approver:T5', 'ai-review:T9']);
  assert.deepEqual([mine.items[0].start, mine.items[0].end], ['2027-01-12', '2027-01-12'], 'edited task deadline overrides review timer');
  assert.equal(mine.items[1].start, '2026-12-24', 'timer fallback when task has no deadline');
  assert.equal(feeds.approvalWork({...approvals[0], dueAt:null}, 'approver').start, '', 'creation is not a deadline');
  assert.equal(mine.items[0].status, 'Needs your decision');
  assert.equal(mine.items[0].source.href, '/studio?item=' + encodeURIComponent('Planner:C1') + '&tab=Tasks&approval=T1', 'opens the decision on the record timeline');
  assert.equal(mine.items[0].source.id, 'T1', 'Original ID is the task, so the card gets the approval look');
  assert.equal(mine.items[1].status, 'Completed', 'decided by me: hidden by default');
  assert.equal(mine.items[3].aiAgent, 'social', 'AI work to review keeps the AI head');
  assert.deepEqual(mine.sources.map((s) => [s.id, s.state]), [['approvals', 'ready'], ['ai-reviews', 'ready'], ['company-approvals', 'unavailable']], 'one failing source is reported, the rest still load');

  // Pages: both open in List view with completed hidden, remembered per page; the old request workspace stays reachable.
  assert.match(read('lib/work/config.ts'), /requests:\{page:'My Requests'/);
  assert.match(read('lib/work/config.ts'), /approvals:\{page:'My Approvals',title:'Approvals',permission:'workspace\.approvals'/, 'same permission as before');
  const page = read('app/studio/studio-page.tsx');
  assert.match(page, /listScope=workScope==='requests'\|\|workScope==='approvals'/);
  assert.match(page, /\(projectAccess\|\|listScope\?'List':'Week'\)/);
  assert.match(page, /listScope\?\{\.\.\.defaultPreferences,hideCompleted:true\}/);
  assert.match(page, /hideCompleted:hide===null\?true:hide==='1'/);
  assert.match(page, /listScope\?'All records':'Month'/, 'undated requests are not filtered out by a month window');
  assert.match(page, /href="\/my-requests\?view=sent">Incoming, drafts &amp; older requests/);
  assert.match(page, /\['review','Needs approval','review'\]/);
  const requests = load('app/work/requests-page.tsx', { react: { useEffect() {}, useState: (v) => [v, () => {}] }, '@/app/studio/studio-page': () => null, '@/app/assignments/request-workspace': () => null, 'react/jsx-runtime': { jsx: () => null, jsxs: () => null } });
  assert.equal(requests.classicRequestLink('?request=R1'), true);
  assert.equal(requests.classicRequestLink('?view=incoming'), true);
  assert.equal(requests.classicRequestLink('?compose=1'), true);
  assert.equal(requests.classicRequestLink(''), false);
  assert.match(read('app/page.tsx'), /activePage==='My Requests'\?<RequestsPage/);

  // Approval rows get Review, never Mark Complete; My Tasks lists active steps once, under Needs approval.
  const actions = read('app/studio/record-actions.tsx');
  assert.match(actions, /const canComplete=!approval&&/);
  assert.match(actions, /<ShieldCheck\/>\{completed\(data,entry\.status,entry\.source\)\?'View decision':'Review'\}/);
  const work = read('lib/work/read.ts');
  assert.match(work, /a\.state==='active'\),ids=new Set/);
  assert.match(work, /assigned\.splice\(i,1\)/);
  console.log('my work pages: ok');
})().catch((e) => { console.error(e); process.exit(1); });
