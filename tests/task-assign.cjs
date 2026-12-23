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
assert.match(editor, /onPick=\{name=>\{const at=taskPick\.index;setTaskPick\(null\);insertTask\(at,name\);\}\}/);
assert.match(editor, /'Assigned To':assignee/);
assert.match(editor, /onAiTask=\{aiParent\?/);
// Department templates use the same department list: heads manage theirs, admins all, project-only accounts none.
const td = load('lib/approvals/template-departments.ts', { '../access': {}, '../assignments/head-policy': head, '../work/team-policy': policy });
const r1 = td.resolveTemplateDepartments({ admin: false, scoped: false, heads: ['marketing'], affiliations: ['sales', undefined] });
assert.deepEqual(r1.manage, ['marketing']); assert.deepEqual(r1.member.sort(), ['marketing', 'sales']);
assert.deepEqual(td.resolveTemplateDepartments({ admin: true, scoped: false, heads: [], affiliations: [] }).manage.length, head.ACCEPTANCE_DEPARTMENTS.length);
assert.deepEqual(td.resolveTemplateDepartments({ admin: true, scoped: true, heads: ['marketing'], affiliations: ['sales'] }), { member: [], manage: [] });
assert.deepEqual(td.resolveTemplateDepartments({ admin: false, scoped: false, heads: ['nope'], affiliations: ['nope'] }), { member: [], manage: [] }, 'unknown departments are ignored');
console.log('task assign: ok');
