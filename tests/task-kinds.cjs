// AI tasks and approval steps look different from ordinary tasks everywhere. Synthetic data only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (file, stubs = {}) => {
  const src = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => stubs[n] ?? require(n)); return m.exports;
};
const PREFIX = '[AI-WORKFORCE:v1]\n';
const headPolicy = load('lib/assignments/head-policy.ts');
const supervision = load('lib/workforce/supervision.ts', { '../assignments/head-policy': headPolicy });
const ALL = ['coordinator', 'social', 'quality', 'research', 'ads', 'join_tour', 'marketing_project', 'fund_outreach', 'proposal_fund', 'video'];
const agent = load('lib/workforce/task-agent.ts', { './supervision': supervision, './model': {
  PROFILES: ALL.map((id) => ({ id })),
  decode: (raw) => { if (!raw.startsWith(PREFIX)) return null; return JSON.parse(raw.slice(PREFIX.length)); },
} });

// AI agents use the staff department list: same keys, same labels, the approved homes.
assert.deepEqual(Object.keys(supervision.AI_DEPARTMENTS), headPolicy.ACCEPTANCE_DEPARTMENTS.map((d) => d.id));
assert.deepEqual(Object.values(supervision.AI_DEPARTMENTS), headPolicy.ACCEPTANCE_DEPARTMENTS.map((d) => d.label));
assert.deepEqual(supervision.HOME_DEPARTMENT, { coordinator: 'central', social: 'marketing', quality: 'marketing', research: 'marketing', ads: 'marketing', join_tour: 'sales', marketing_project: 'projects', fund_outreach: 'projects', proposal_fund: 'finance', pipeline: 'sales', costing: 'operations', reconciliation: 'finance', creative: 'marketing', product_design: 'operations', tour_ops: 'operations', web_growth: 'marketing', partner_crm: 'sales', knowledge: 'central', video: 'marketing' });
assert.equal(supervision.agentDepartment('join_tour', { supervision: { join_tour: { department: 'operations' } } }), 'operations', 'a saved supervision choice wins');
assert.equal(supervision.agentDepartment('join_tour', { supervision: { join_tour: { department: 'nowhere' } } }), 'sales', 'an unknown saved value falls back to the default');
const charter = (dept) => ({ id: 'C' + dept, values: ['Standing charter for the AI team', PREFIX + JSON.stringify({ version: 1, profile: 'coordinator', supervision: { proposal_fund: { department: dept } } })] });
const tracker = (rows) => ({ tables: { Tracker: { schema: { headers: ['Task Description', 'Remarks'] }, rows } } });
assert.equal(agent.agentDepartments(tracker([])).proposal_fund, 'finance');
assert.equal(agent.agentDepartments(tracker([charter('projects')])).proposal_fund, 'projects', 'the saved charter is read');
assert.equal(agent.agentDepartments(tracker([charter('projects'), charter('sales')])).proposal_fund, 'finance', 'two charters: defaults, never a guess');
assert.equal(agent.taskAgent(PREFIX + JSON.stringify({ version: 1, profile: 'social' })), 'social');
assert.equal(agent.taskAgent('Ordinary remarks'), '');
assert.equal(agent.taskAgent(PREFIX + '{broken'), '', 'unreadable assignment is treated as a person task, never an error');
assert.equal(agent.taskAgent(PREFIX + JSON.stringify({ version: 1, profile: 'unknown' })), '');
const data = { tables: { Tracker: { schema: { headers: ['Task ID', 'Remarks'] }, rows: [
  { id: 'T1', values: ['T1', PREFIX + JSON.stringify({ version: 1, profile: 'coordinator' })] }, { id: 'T2', values: ['T2', 'note'] },
] } } };
agent.attachAgents(data);
assert.equal(data.tables.Tracker.rows[0].aiAgent, 'coordinator');
assert.equal(data.tables.Tracker.rows[1].aiAgent, undefined);

// Wiring: both data routes label rows; every card type shows the kind.
assert.match(read('app/api/studio/route.ts'), /attachAgents\(windowed\);await attachApprovals\(windowed\)/);
assert.match(read('app/api/studio/route.ts'), /attachAgents\(scoped as Dataset\);await attachApprovals/);
assert.match(read('lib/work/model.ts'), /aiAgent:taskAgent\(get\('Remarks'\)\)/);
assert.match(read('lib/work/studio-adapter.ts'), /aiAgent:item\.aiAgent/);
// AI tasks go to their agent's department hub, and only there (Company work still shows all).
assert.match(read('lib/work/model.ts'), /department:e\.source==='Tracker'&&taskAgent\(get\('Remarks'\)\)\?aiDepartments\[/);
const work = read('lib/work/read.ts');
assert.match(read('lib/work/model.ts'), /departments:\[\.\.\.new Set<WorkDepartment>\(\[aiDepartments\[[^\]]+\],\.\.\.\(saved\(get\('Related Record Type'\),get\('Content Reference \/ Planner Row'\)\)\?\['marketing' as const\]/, 'linked to a saved marketing record: also on Marketing');
assert.match(work, /const hubs=\(item:WorkItem\)=>item\.departments\|\|\[item\.department\]/);
assert.match(work, /accept\('ai-tasks','Tasks assigned to this department'/);
assert.match(work, /hubs\(item\)\.includes\(config\.department!\)/);
assert.match(work, /scope==='team'\)result=result\.filter\(item=>hubs\(item\)\.some/);
assert.match(work, /wantsAi&&await permitted\('marketing\.tasks'\)/, 'AI tasks keep the AI office access rule');
assert.match(read('app/api/work/studio/route.ts'), /attachApprovals\(data as unknown as Dataset,row=>String\(row\.values\[at\]/);
for (const f of ['app/studio/studio-record-card.tsx', 'app/studio/calendar-record.tsx']) {
  const s = read(f); assert.match(s, /data-task-kind=\{taskKind\(entry\.record\)/, f); assert.match(s, /<TaskKindMark row=\{entry\.record\}/, f);
}
const editor = read('app/studio/record-editor.tsx');
assert.match(editor, /data-task-kind=\{approvalRow\?'approval':row\.aiAgent\?'ai':undefined\}/);
assert.match(editor, /<TaskKindMark row=\{row\} size=\{26\}\/>/);
const kind = read('app/studio/task-kind.tsx');
assert.match(kind, /<AgentCharacter profile=\{row\.aiAgent\}/, 'AI cards always carry the animated agent head');
const css = read('app/studio/task-kinds.css');
assert.match(css, /--task-ai-surface:linear-gradient\(135deg,#ffffff 35%,#efeaff\)/, 'AI cards use one quiet two-stop gradient');
assert.match(css, /border:1px solid var\(--task-ai-border\)!important;box-shadow:none!important/, 'no heavy side bar on AI cards');
assert.match(read('app/workforce/workforce.css'), /linear-gradient\(145deg,#dcedff,#e5deff 65%,#d4f5f4\)/, 'AI page gradient unchanged');
assert.match(css, /\.studio-record-item\[data-task-kind=approval\]/);
assert.match(css, /\.task-timeline-step\[data-task-kind=ai\]/);
console.log('task kinds: ok');
