// AI tasks are ordinary timeline tasks: an AI Workforce assignment is stored in the task's Remarks.
// This labels those rows with their agent so every task card can show the AI look and the agent's animated head.
import { decode, PROFILES, type ProfileId } from './model';
import type { Dataset, RecordRow } from '../studio/model';
import { agentDepartment, type AgentDepartment } from './supervision';

const KNOWN = new Set<string>(PROFILES.map((p) => p.id));

/** The agent an AI task belongs to, or '' for a person's task. */
export function taskAgent(remarks: unknown): ProfileId | '' {
  const raw = String(remarks || '');
  if (!raw.startsWith('[AI-WORKFORCE:')) return '';
  try {
    const profile = decode(raw)?.profile;
    return profile && KNOWN.has(profile) ? profile : '';
  } catch { return ''; }
}

/** Each agent's department, read once from the coordinator's standing charter (where supervision is saved). */
export function agentDepartments(data: Dataset): Record<ProfileId, AgentDepartment> {
  const t = data.tables?.Tracker;
  const at = t?.schema.headers.indexOf('Remarks') ?? -1, title = t?.schema.headers.indexOf('Task Description') ?? -1;
  const charters = at < 0 || title < 0 ? [] : (t!.rows as RecordRow[]).flatMap((row) => {
    if (!/^Standing charter\b/i.test(String(row.values[title] || ''))) return [];
    try { const a = decode(String(row.values[at] || '')); return a?.profile === 'coordinator' ? [a] : []; } catch { return []; }
  });
  // Two charters means nobody can say which is in force: fall back to the defaults rather than guess.
  const control = charters.length === 1 ? charters[0] : undefined;
  return Object.fromEntries(PROFILES.map((p) => [p.id, agentDepartment(p.id, control)])) as Record<ProfileId, AgentDepartment>;
}

export function attachAgents(data: Dataset) {
  const t = data.tables?.Tracker;
  const at = t?.schema.headers.indexOf('Remarks') ?? -1;
  if (!t || at < 0) return data;
  for (const row of t.rows as Array<RecordRow & { aiAgent?: ProfileId }>) {
    const agent = taskAgent(row.values[at]);
    if (agent) row.aiAgent = agent;
  }
  return data;
}
