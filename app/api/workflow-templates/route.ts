import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { OWNER_EMAIL, getRole } from '@/lib/access';
import { callStudio } from '@/lib/studio/server';
import { value, type Dataset } from '@/lib/studio/model';
import { projectAssignees } from '@/lib/projects/grant-studio';
import { recordAccess } from '@/lib/approvals/access';
import { APPROVAL_STAGE, cleanDeadline, cleanMode, cleanPurpose, ordered, type Approval } from '@/lib/approvals/model';
import { addEvent, approvalDb, ensureApprovals, insertApproval, recordApprovals } from '@/lib/approvals/store';
import { evaluateRecord, peers, recordDeadline, reviewerRefusal, selfApprovalRefusal, timeline } from '@/lib/approvals/engine';
import { templateDepartments } from '@/lib/approvals/template-departments';
import { ACCEPTANCE_DEPARTMENTS } from '@/lib/assignments/head-policy';
import { BUILT_IN, cleanSteps, stepDate, type TemplateScope, type TemplateStep, type WorkflowTemplate } from '@/lib/approvals/templates';

const headers = { 'Cache-Control': 'no-store' };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const lower = (s: string) => String(s || '').trim().toLowerCase();
const load = async () => callStudio({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'] }) as unknown as Promise<Dataset>;
function parseRecord(raw: unknown) {
  const m = /^(Content|Project):([\w-]{1,100})$/.exec(String(raw || ''));
  return m ? { type: m[1] as Approval['recordType'], id: m[2] } : null;
}
type Row = { id: string; name: string; scope: string; scope_id: string; record_type: string; steps_json: string; created_by: string };
const shape = (r: Row): WorkflowTemplate => ({ id: r.id, name: r.name, scope: r.scope as TemplateScope, scopeId: r.scope_id, recordType: r.record_type as WorkflowTemplate['recordType'], steps: JSON.parse(r.steps_json), createdBy: r.created_by });
const isAdmin = async (email: string) => lower(email) === OWNER_EMAIL || ['owner', 'admin'].includes(String(await getRole(email)));
/** Department templates follow department membership; see lib/approvals/template-departments. */
async function visible(email: string, type: string, project: string, departments: string[] = []) {
  const db = approvalDb(); await ensureApprovals(db);
  // Placeholders only; department ids are bound as values.
  const inDepartments = departments.length ? ` OR (scope='department' AND scope_id IN (${departments.map(() => '?').join(',')}))` : '';
  const rows = (await db.prepare(`SELECT * FROM workflow_templates WHERE record_type=? AND (scope='organization' OR (scope='personal' AND lower(created_by)=?) OR (scope='project' AND scope_id=?)${inDepartments}) ORDER BY name`)
    .bind(type, lower(email), project || '\u0000', ...departments).all<Row>()).results;
  return [...BUILT_IN.filter((t) => t.recordType === type), ...rows.map(shape)];
}

export async function GET(request: Request) {
  try {
    const user = await getChatGPTUser(); if (!user) return fail('Sign in required', 401);
    const record = parseRecord(new URL(request.url).searchParams.get('record')); if (!record) return fail('Choose a saved record.');
    const data = await load(), access = await recordAccess(user.email, data, record.type, record.id);
    if (!access.manage) return fail('Task edit access is required to use workflow templates.', 403);
    const admin = await isAdmin(user.email), departments = access.scoped ? { member: [], manage: [] } : await templateDepartments(user.email, admin);
    return NextResponse.json({ templates: await visible(user.email, record.type, access.project, departments.member), project: access.project, canOrganization: admin,
      departments: ACCEPTANCE_DEPARTMENTS.filter((d) => departments.manage.includes(d.id as never)).map((d) => ({ id: d.id, label: d.label })),
      departmentLabels: Object.fromEntries(ACCEPTANCE_DEPARTMENTS.map((d) => [d.id, d.label])) }, { headers });
  } catch (error) { return fail(error instanceof Error ? error.message : 'Templates could not be loaded.', 502); }
}

type Body = { action: 'save' | 'apply' | 'delete'; record?: string; name?: string; scope?: TemplateScope; department?: string; template?: string; approvers?: Record<string, string>; requestId?: string; id?: string };
export async function POST(request: Request) {
  try {
    const user = await getChatGPTUser(); if (!user) return fail('Sign in required', 401);
    const body = await request.json() as Body, me = lower(user.email), actor = { email: user.email, name: user.fullName || user.displayName || user.email };
    const db = approvalDb(); await ensureApprovals(db);
    if (body.action === 'delete') {
      const row = await db.prepare('SELECT * FROM workflow_templates WHERE id=?').bind(String(body.id || '')).first<Row>();
      if (!row) return fail('Template not found.', 404);
      const headOf = row.scope === 'department' && (await templateDepartments(user.email, await isAdmin(user.email))).manage.includes(row.scope_id as never);
      if (lower(row.created_by) !== me && me !== OWNER_EMAIL && !headOf) return fail('Only the person who saved this template, or a head of its department, can delete it.', 403);
      await db.prepare('DELETE FROM workflow_templates WHERE id=?').bind(row.id).run();
      return NextResponse.json({ ok: true }, { headers });
    }
    const record = parseRecord(body.record); if (!record) return fail('Choose a saved record.');
    const data = await load(), access = await recordAccess(user.email, data, record.type, record.id);
    if (!access.manage) return fail('Task edit access is required to use workflow templates.', 403);
    const tracker = data.tables.Tracker; if (!tracker) return fail('Tasks are unavailable.', 503);
    const deadline = recordDeadline(data, record.type, record.id);

    if (body.action === 'save') {
      const name = String(body.name || '').trim().slice(0, 120); if (!name) return fail('Name the template.');
      const scope: TemplateScope = body.scope === 'organization' || body.scope === 'project' || body.scope === 'department' ? body.scope : 'personal';
      if (scope === 'organization' && !await isAdmin(user.email)) return fail('Only administrators can save organization templates.', 403);
      const department = scope === 'department' ? String(body.department || '') : '';
      if (scope === 'department' && (access.scoped || !(await templateDepartments(user.email, await isAdmin(user.email))).manage.includes(department as never))) return fail('Only a head of that department, or an administrator, can save its templates.', 403);
      if (scope === 'project' && !access.project) return fail('This record is not linked to a project.');
      const approvals = await recordApprovals(record.type, record.id), byTask = new Map(approvals.filter((a) => a.state !== 'cancelled').map((a) => [a.task, a]));
      const rows = ordered(timeline(data, record.type, record.id, approvals)).filter((t) => !t.cancelled), index = new Map(rows.map((t, i) => [t.id, i]));
      const steps: TemplateStep[] = rows.map((t) => {
        const row = tracker.rows.find((r) => r.id === t.id)!, a = byTask.get(t.id), due = row.rawDates?.Deadline || value(tracker, row, 'Deadline');
        const offset = deadline && due && !Number.isNaN(Date.parse(due)) ? Math.round((Date.parse(due.slice(0, 10) + 'T12:00:00+07:00') - Date.parse(deadline)) / 86400_000) : null;
        return {
          title: a?.title || value(tracker, row, 'Task Description') || t.id, kind: a ? 'approval' : 'task', stage: a ? APPROVAL_STAGE : value(tracker, row, 'Workflow Stage'),
          role: a ? '' : value(tracker, row, 'Assigned To'), offsetDays: offset,
          ...(a ? { approval: { purpose: a.purpose, mode: a.mode, prerequisites: a.prerequisites.map((id) => index.get(id)).filter((n): n is number => n !== undefined), deadline: a.deadline, blocking: a.blocking, approver: a.approver } } : {}),
        };
      });
      const clean = cleanSteps(steps), now = new Date().toISOString(), id = crypto.randomUUID();
      await db.prepare('INSERT INTO workflow_templates (id,name,scope,scope_id,record_type,steps_json,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(id, name, scope, scope === 'project' ? access.project : scope === 'department' ? department : '', record.type, JSON.stringify(clean), user.email, now, now).run();
      return NextResponse.json({ ok: true, template: { id, name, scope, steps: clean } }, { headers });
    }

    if (body.action === 'apply') {
      const template = (await visible(user.email, record.type, access.project, access.scoped ? [] : (await templateDepartments(user.email, await isAdmin(user.email))).member)).find((t) => t.id === body.template);
      if (!template) return fail('Template not found for this record.', 404);
      const people = (((await callStudio({ action: 'v4.teamDirectory' })) as unknown as { people: Array<{ name: string; email: string; status?: string }> }).people || []).filter((p) => lower(p.status || 'active') === 'active');
      const pool = access.scoped ? new Set(access.project ? await projectAssignees(access.project, people) : []) : null;
      const owners = tracker.schema.fields.find((f) => f.name === 'Assigned To');
      const status = tracker.schema.fields.find((f) => f.name === 'Status')?.options?.find((o) => /^not started$/i.test(o)) || 'Not Started';
      const warnings: string[] = [];
      // Validate every approver before anything is created, so a template is applied whole or not at all.
      const approvers = new Map<number, { name: string; email: string }>();
      for (const [i, step] of template.steps.entries()) {
        if (step.kind !== 'approval') continue;
        const chosen = lower(body.approvers?.[String(i)] || step.approval?.approver || '');
        const person = people.find((p) => lower(p.email) === chosen && (!pool || pool.has(p.name) || lower(p.email) === OWNER_EMAIL));
        if (!person) return fail(`Choose an approver for step ${i + 1}: ${step.title}.`, 422);
        const refusal = await reviewerRefusal(person.email, { recordType: record.type, recordId: record.id, purpose: cleanPurpose(step.approval?.purpose) });
        if (refusal) return fail(`Step ${i + 1} (${person.name}): ${refusal}`, 422);
        const own = await selfApprovalRefusal(person.email, [actor.email], cleanPurpose(step.approval?.purpose));
        if (own) return fail(`Step ${i + 1}: ${own}`, 422);
        approvers.set(i, person);
      }
      const created: string[] = [], existing = peers(data, record.type, record.id);
      let after = ordered(timeline(data, record.type, record.id)).at(-1)?.id;
      for (const [i, step] of template.steps.entries()) {
        const person = approvers.get(i);
        const role = person ? person.name : step.role;
        const assignable = !!role && (!owners?.options?.length || owners.options.includes(role)) && (!pool || pool.has(role));
        if (step.role && !person && !assignable) warnings.push(`Step ${i + 1}: ${step.role} is not available here, so it was left unassigned.`);
        const changes: Record<string, string> = { 'Task Description': step.title, 'Workflow Stage': step.kind === 'approval' ? APPROVAL_STAGE : step.stage, 'Related Record Type': record.type, 'Content Reference / Planner Row': record.id, Status: status };
        if (assignable) changes['Assigned To'] = role;
        const date = stepDate(deadline, step.offsetDays); if (date) changes.Deadline = date;
        const result = await callStudio({ action: 'v4.insertWorkflowTask', sheet: 'Tracker', changes, placement: { type: record.type, id: record.id, after }, requestId: (body.requestId || crypto.randomUUID()) + ':' + i, actorEmail: actor.email, actorName: actor.name }) as unknown as { id?: string };
        const id = String(result?.id || ''); if (!id) return fail(`Step ${i + 1} could not be created. ${created.length} earlier steps were added; refresh before retrying.`, 502);
        created.push(id); after = id;
      }
      const now = new Date().toISOString();
      for (const [i, step] of template.steps.entries()) {
        const person = approvers.get(i); if (!person || !step.approval) continue;
        const mode = cleanMode(step.approval.mode);
        const approval: Approval = {
          task: created[i], recordType: record.type, recordId: record.id, title: step.title, purpose: cleanPurpose(step.approval.purpose), approver: person.email, approverName: person.name,
          requester: actor.email, requesterName: actor.name, mode, prerequisites: mode === 'selected' ? step.approval.prerequisites.map((n) => created[n]).filter(Boolean) : [],
          deadline: cleanDeadline(step.approval.deadline), blocking: step.approval.blocking !== false, message: '', destinations: [], state: 'planned', round: 1, revision: 1,
          activatedAt: null, dueAt: null, decidedBy: null, decidedAt: null, attention: null, createdAt: now, updatedAt: now,
        };
        if (await insertApproval(approval)) await addEvent({ task: approval.task, round: 1, kind: 'created', actor: actor.email, summary: `Approval step created from template “${template.name}” by ${actor.name}` });
      }
      // Approvals are sent only once the saved workflow's own conditions are met; nothing is copied from the source.
      await evaluateRecord(await load(), record.type, record.id, actor.email);
      return NextResponse.json({ ok: true, created, warnings, appendedAfter: existing.length }, { headers });
    }
    return fail('Unknown action.');
  } catch (error) { return fail(error instanceof Error ? error.message : 'The template could not be saved.', 502); }
}
