// AI tasks are ordinary timeline tasks: an AI Workforce assignment is stored in the task's Remarks.
// This labels those rows with their agent so every task card can show the AI look and the agent's animated head.
import { decode, PROFILES, type ProfileId } from './model';
import type { Dataset, RecordRow } from '../studio/model';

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
