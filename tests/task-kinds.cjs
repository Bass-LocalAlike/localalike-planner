// AI tasks and approval steps look different from ordinary tasks everywhere. Synthetic data only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (file, stubs = {}) => {
  const src = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, (n) => stubs[n] ?? require(n)); return m.exports;
};
const PREFIX = '[AI-WORKFORCE:v1]\n';
const agent = load('lib/workforce/task-agent.ts', { './model': {
  PROFILES: [{ id: 'social' }, { id: 'coordinator' }],
  decode: (raw) => { if (!raw.startsWith(PREFIX)) return null; return JSON.parse(raw.slice(PREFIX.length)); },
} });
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
assert.match(css, /linear-gradient\(145deg,#dcedff,#e5deff 65%,#d4f5f4\)/, 'same gradient as the AI pages');
assert.match(read('app/workforce/workforce.css'), /linear-gradient\(145deg,#dcedff,#e5deff 65%,#d4f5f4\)/, 'AI page gradient unchanged');
assert.match(css, /\.studio-record-item\[data-task-kind=approval\]/);
assert.match(css, /\.task-timeline-step\[data-task-kind=ai\]/);
console.log('task kinds: ok');
