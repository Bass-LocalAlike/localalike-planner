// Add step → two task types: a person (by department or active project) or an AI agent (by department).
// Synthetic people only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (file, stubs = {}) => {
  const src = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => stubs[n] ?? require(n)); return m.exports;
};
const policy = load('lib/work/team-policy.ts');
const head = load('lib/assignments/head-policy.ts', new Proxy({}, { get: () => ({}) }));
const opts = load('lib/work/assign-options.ts', { '../assignments/head-policy': head, './team-policy': policy });

assert.equal(policy.departmentAlias(' Central Team '), 'central');
assert.equal(policy.departmentAlias('operation'), 'operations');
assert.equal(policy.departmentAlias('Unknown'), undefined);

const people = opts.uniqueContacts([
  { name: 'Ploy', email: 'ploy@example.test' }, { name: 'Ann', email: 'ann@example.test' },
  { name: 'Same', email: 'a@example.test' }, { name: 'Same', email: 'b@example.test' }, { name: '', email: 'x@example.test' },
]);
assert.deepEqual(people.map((p) => p.name), ['Ploy', 'Ann'], 'a name two entries share cannot be assigned unambiguously');
assert.equal(policy.departmentAlias('Project'), 'projects', 'project settings write the department as "Project"');
const everyone = opts.withExternal(people, ['guest@partner.example.test', 'PLOY@example.test', 'nameless@partner.example.test'], (e) => (e === 'guest@partner.example.test' ? 'Guest Editor' : ''));
assert.deepEqual(everyone.map((p) => [p.name, !!p.external]), [['Ploy', false], ['Ann', false], ['Guest Editor', true], ['nameless@partner.example.test', true]], 'external and project-only people are offered by name or email');
const memberships = [
  { email: 'ploy@example.test', department: 'Marketing', role: 'member' },
  { email: 'ann@example.test', department: 'central team', role: 'member' },
  { email: 'ann@example.test', department: 'marketing', role: 'lead' },
  { email: 'ploy@example.test', department: 'Project', role: 'project', via: 'CPOT Advertisement' },
  { email: 'guest@partner.example.test', department: 'Marketing', role: 'project', via: 'CPOT Advertisement' },
  { email: 'ann@example.test', department: 'Marketing', role: 'project', via: 'CPOT Advertisement' },
  { email: 'stranger@example.test', department: 'Sales', role: 'member' },
];
const groups = opts.groupDepartments(everyone, memberships, { social: 'marketing', coordinator: 'central', video: 'marketing' });
const by = Object.fromEntries(groups.map((g) => [g.id, g]));
assert.equal(groups.length, head.ACCEPTANCE_DEPARTMENTS.length, 'every default department is listed');
assert.deepEqual(groups.map((g) => g.id), head.ACCEPTANCE_DEPARTMENTS.map((d) => d.id));
assert.deepEqual(by.sales.people, [], 'a department with nobody in it is still listed; unknown people are not invented');
assert.deepEqual(by.marketing.people.map((p) => [p.name, p.role]), [['Ann', 'lead'], ['Ploy', 'member'], ['Guest Editor', 'project']], 'leads first; one entry per person, strongest role');
assert.equal(by.marketing.people[2].via, 'CPOT Advertisement');
assert.deepEqual(by.central.people.map((p) => p.name), ['Ann'], 'one person, several departments, a different role in each');
assert.deepEqual(by.projects.people.map((p) => [p.name, p.role]), [['Ploy', 'project']], 'people on a project are listed under its department');
assert.deepEqual(by.marketing.agents, ['social', 'video'], 'AI agents sit in the same departments as staff');
assert.deepEqual(by.central.agents, ['coordinator']);
// At most two leads per department; the person's existing departments never count against them.
assert.equal(head.MAX_DEPARTMENT_LEADS, 2);
assert.equal(head.leadLimitReached(['marketing'], [], [['marketing'], ['sales']]), '');
assert.equal(head.leadLimitReached(['marketing', 'sales'], [], [['marketing'], ['marketing', 'sales']]), 'Marketing');
assert.equal(head.leadLimitReached(['marketing'], ['marketing'], [['marketing'], ['marketing']]), '', 'keeping a lead role already held is allowed');
assert.equal(head.leadLimitReached([], [], [['marketing'], ['marketing']]), '', 'removing is always allowed');
const store = read('lib/assignments/head-store.ts');
assert.match(store, /leadLimitReached\(next,departments\(before\),others\)/, 'saving a head checks the limit');
assert.equal(opts.activeProject('In Progress'), true);
for (const s of ['Completed', 'Cancelled', 'Canceled', 'archived', 'ยกเลิก']) assert.equal(opts.activeProject(s), false, s);

// Route: read-only, scoped accounts never list the staff directory, AI only for task editors.
const route = read('app/api/work/assign-options/route.ts');
assert.doesNotMatch(route, /export async function (POST|PUT|DELETE)/);
assert.match(route, /const staff=scope===null/);
assert.match(route, /if\(!staff\)return json\(\{projects,canAssignAi,departments:\[\]\}/, 'project-only accounts get no staff departments');
assert.match(route, /canAssignAi=staff&&marketing\.edit/);
assert.match(route, /allowsProject\(scope,project\)/, 'project people only for projects the caller can open');
assert.match(route, /filter\(c=>!c\.expired&&/, 'expired project access is not offered');
assert.match(route, /if\(head\.effective\)/, 'only confirmed heads are leads');
const ui = read('app/studio/task-assign.tsx');
assert.doesNotMatch(ui, /departments\.filter\(d=>d\.people\.length\)/, 'empty departments are not hidden');

// UI: the menu offers both types; AI goes through AI Workforce; the person path opens the usual editor with them assigned.
const step = read('app/studio/approval-step.tsx');
assert.match(step, /<b>Task for a person<\/b>/); assert.match(step, /<b>Task for AI<\/b>/);
const assign = read('app/studio/task-assign.tsx');
assert.match(assign, /fetch\('\/api\/workforce',\{method:'POST'[\s\S]{0,200}action:'assign'/);
assert.match(assign, /AgentCharacter profile=\{id\}/, 'agents are shown with their heads');
const editor = read('app/studio/record-editor.tsx');
assert.match(editor, /'Assigned To':assignee/);
assert.match(editor, /onAiTask=\{aiParent\?/);
// Department templates use the same department list: heads manage theirs, admins all, project-only accounts none.
const td = load('lib/approvals/template-departments.ts', { '../access': {}, '../assignments/head-policy': head, '../work/team-policy': policy });
const r1 = td.resolveTemplateDepartments({ admin: false, scoped: false, heads: ['marketing'], affiliations: ['sales', undefined] });
assert.deepEqual(r1.manage, ['marketing']); assert.deepEqual(r1.member.sort(), ['marketing', 'sales']);
assert.deepEqual(td.resolveTemplateDepartments({ admin: true, scoped: false, heads: [], affiliations: [] }).manage.length, head.ACCEPTANCE_DEPARTMENTS.length);
assert.deepEqual(td.resolveTemplateDepartments({ admin: true, scoped: true, heads: ['marketing'], affiliations: ['sales'] }), { member: [], manage: [] });
assert.deepEqual(td.resolveTemplateDepartments({ admin: false, scoped: false, heads: ['nope'], affiliations: ['nope'] }), { member: [], manage: [] }, 'unknown departments are ignored');
// A task keeps the department it was assigned to: saved with the task, read by the Work hubs.
const td2 = load('lib/work/task-departments.ts', { 'cloudflare:workers': { env: {} }, '../assignments/head-policy': head });
assert.equal(td2.isDepartment('sales'), true); assert.equal(td2.isDepartment('nope'), false); assert.equal(td2.isDepartment(''), false);
const saved = new Map([['T1', 'sales']]);
const task = { department: 'marketing', source: { system: 'Marketing', table: 'Tracker', id: 'T1' } };
assert.deepEqual(td2.withTaskDepartment(task, saved).departments, ['sales', 'marketing'], 'its own department first, and still on Marketing for marketing content');
assert.equal(td2.withTaskDepartment(task, saved).taskDepartment, 'sales');
const unsaved = { ...task, source: { ...task.source, id: 'T2' } };
assert.equal(td2.withTaskDepartment(unsaved, saved), unsaved, 'a task without a saved department keeps its existing hub');
assert.equal(td2.withTaskDepartment({ ...task, source: { system: 'Company', table: 'Tracker', id: 'T1' } }, saved).taskDepartment, undefined, 'only Task Tracker tasks');
const read2 = read('lib/work/read.ts');
assert.match(read2, /\(!!i\.aiAgent\|\|!!i\.taskDepartment\)&&hubs\(i\)/, 'a department hub lists tasks assigned to that department');
const studioRoute = read('app/api/studio/route.ts');
assert.match(studioRoute, /body\.sheet==='Tracker'&&!body\.id&&body\.taskDepartment/, 'saved only when a new task is created');
const tdRoute = read('app/api/work/task-department/route.ts');
assert.match(tdRoute, /pageAccess\(user\.email,'marketing\.tasks'\)\)\.edit/, 'changing a task department needs Task Tracker edit access');
assert.match(read('app/studio/record-editor.tsx'), /onPick=\{\(name,department\)=>/);
// One shared picker: Department › Team › people with AI members, used for Assigned to and every approver box.
const picker = read('app/studio/person-picker.tsx');
assert.match(picker, /AI members/); assert.match(picker, /Not in a department yet/); assert.match(picker, /h5>\{team\}/, 'people are grouped by team inside a department');
assert.match(picker, /aria-disabled=\{!onPickAi\}/, 'AI members are listed; they take new work only through Task for AI');
assert.match(editor, /<PersonPicker label=\{'Assigned to for '\+row\.id\}/);
assert.match(editor, /fetch\('\/api\/work\/task-department'/, 'reassigning by department moves the task to that department');
assert.match(editor, /row\.aiAgent\?<div className="task-timeline-owner task-timeline-ai-owner"><small>AI member<\/small>/, 'an AI task shows its agent, with the accountable person beside it');
const steps = read('app/studio/approval-step.tsx');
assert.equal((steps.match(/<ApproverPicker /g) || []).length, 3, 'new approval, reassign and template approvers all use the picker');
assert.match(steps, /allow=\{p=>allowed\.has\(p\.email\.toLowerCase\(\)\)\}/, 'only people allowed to approve are offered');
assert.doesNotMatch(read('app/studio/approval-step.css'), /\.approval-form>label,/, 'the checkbox row is not stretched by the field style');
// Work hubs: one Add button (Assign work in a popup, Add task/project, Content only on Marketing); no Sales block on hubs.
const hubAdd = read('app/studio/work-hub-add.tsx'), studio = read('app/studio/studio-page.tsx');
assert.match(hubAdd, /openAssignWork\(/, 'Assign work opens the one shared request popup');
assert.doesNotMatch(hubAdd, /<Dialog|<RequestWorkspace/, 'no second popup behind the request form');
assert.match(hubAdd, /\{department:department as Department\}/, "the hub's own department is chosen first");
const compose = read('app/assignments/new-request-dialog.tsx');
assert.ok(compose.indexOf('Send to department<select') < compose.indexOf('Request type<select'), 'department comes before type');
assert.match(compose, /REQUEST_TYPES\.filter\(t=>t\.department===form\.department\|\|!t\.department/, 'types follow the department, Other always offered');
assert.match(compose, /\['request','Request'\],\['files'/, 'the request popup uses tabs');
assert.match(hubAdd, /department==='marketing'\?\[\['content'/, 'Add content is offered on Marketing only');
assert.match(studio, /hubDepartment\?<WorkHubAdd /);
assert.match(studio, /taskDepartment:hubDepartment/, 'a task added in a hub belongs to that hub');
assert.doesNotMatch(read('app/page.tsx'), /activePage==='Sales Work Hub'&&<StructureWorkspace/, 'Sales links and website requests are not drawn on the Work hub');
// One department list: Assign work, People defaults and department-head acceptance name the same nine, in order.
{
  const names = (src, re) => [...src.matchAll(re)].map((m) => m[1]);
  const acceptance = names(read('lib/assignments/head-policy.ts').split('export function')[0], /label:'([^']+)'/g);
  const structure = names(read('app/navigation/company-structure.ts').split('export const DEPARTMENTS')[1], /name:'([^']+)'/g);
  const people = names(read('lib/people/model.ts').match(/DEFAULT_DEPARTMENTS=\[([^\]]+)\]/)[1], /'([^']+)'/g);
  assert.deepEqual(structure, acceptance, 'Assign work lists the same departments as acceptance');
  assert.deepEqual(people, acceptance, 'People defaults are the same departments');
  assert.match(read('lib/work/assign-options.ts'), /\.\.\.custom\.map\(name=>\(\{id:name,label:name\}\)\)/, 'departments added in People appear in the picker');
}
// A department is saved only for a task that exists in the Task Tracker, by someone with Task Tracker edit access.
(async () => {
  let edit = true; const kept = [];
  const route = load('app/api/work/task-department/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ status: init?.status || 200, body }) } }, '@/app/chatgpt-auth': { getChatGPTUser: async () => ({ email: 'lead@example.test' }) },
    '@/lib/access': { pageAccess: async () => ({ view: true, edit }) }, '@/lib/studio/server': { callStudio: async (b) => { assert.equal(b.currentUserEmail, 'lead@example.test'); return { tables: { Tracker: { rows: [{ id: 'T1' }] } } }; } },
    '@/lib/work/task-departments': { isDepartment: td2.isDepartment, setTaskDepartment: async (id, department) => { kept.push([id, department]); return true; } },
  });
  const send = (body) => route.POST(new Request('https://planner.example/api/work/task-department', { method: 'POST', body: JSON.stringify(body) }));
  assert.equal((await send({ task: 'T404', department: 'sales' })).status, 404, 'an unknown task gets no department');
  assert.equal((await send({ task: 'T1', department: 'nope' })).status, 400); assert.equal((await send({ task: ['T1'], department: 'sales' })).status, 400);
  edit = false; assert.equal((await send({ task: 'T1', department: 'sales' })).status, 403); edit = true;
  assert.deepEqual(kept, []); assert.equal((await send({ task: 'T1', department: 'sales' })).status, 200); assert.deepEqual(kept, [['T1', 'sales']]);
  console.log('task assign: ok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
