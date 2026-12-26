// Cancelled work check (owner only). GET is a read-only dry run: every cancelled content record and project with
// what is still open under it (linked tasks, approval steps, publishing jobs). ?ids=M279,PRJ012 checks named items,
// including clean ones, so a screen that still shows their tasks as open can be identified as a stale view.
// POST repairs the items reviewed in the dry run: it cancels exactly the open task set that was shown (refused whole
// if it changed), then settles approval steps and the publishing queue. Retrying the same request is safe.
import { NextResponse } from 'next/server';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { getRole } from '@/lib/access';
import { callStudio as call } from '@/lib/studio/server';
import { contentProjectId } from '@/lib/studio/project-scope';
import { cancelledReport, settleCancellation, type CancelledItem } from '@/lib/studio/cancel-cascade';
import type { Dataset } from '@/lib/studio/model';

const headers = { 'Cache-Control': 'no-store' };
async function owner() {
  const user = await getChatGPTUser();
  if (!user) return { error: NextResponse.json({ error: 'Sign in required' }, { status: 401 }) };
  if ((await getRole(user.email)) !== 'owner') return { error: NextResponse.json({ error: 'Only the workspace owner can run the cancelled work check.' }, { status: 403 }) };
  return { user };
}

async function report(email: string) {
  const data = await call({ action: 'v4.studio', sheets: ['Tracker', 'Planner', 'Project'], currentUserEmail: email }) as unknown as Dataset;
  const { liveApprovals } = await import('@/lib/approvals/store');
  const { aiTasks } = await import('@/lib/approvals/ai-sync');
  const { publishingDb } = await import('@/lib/studio/publishing/database');
  const approvals = (await liveApprovals()).map((a) => ({ task: a.task, recordType: a.recordType, recordId: a.recordId, state: a.state, title: a.title }));
  const db = await publishingDb();
  const jobs = (await db.prepare("SELECT content_id AS contentId, status FROM studio_publishing WHERE status NOT IN ('published','cancelled','failed')").all<{ contentId: string; status: string }>()).results;
  const ai = aiTasks(data);
  const items = cancelledReport(data as never, (row) => contentProjectId(data, row as never), approvals, jobs, (id) => ai.has(id));
  return { data, items };
}

export async function GET(request: Request) {
  try {
    const who = await owner(); if (who.error) return who.error;
    const { items } = await report(who.user.email);
    const ids = (new URL(request.url).searchParams.get('ids') || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 50);
    if (ids.length) {
      const found = new Map(items.map((i) => [i.id, i]));
      return NextResponse.json({ checkedAt: new Date().toISOString(), named: ids.map((id) => {
        const item = found.get(id);
        if (!item) return { id, verdict: 'not_cancelled', note: 'Not a cancelled content record or project. Nothing to repair here.' };
        return { ...item, verdict: item.needsRepair ? 'needs_repair' : 'clean', note: item.needsRepair ? 'Still open on the server. Review, then repair.' : 'Clean on the server: nothing open. A screen still showing open or overdue tasks for it is a stale view; reload it.' };
      }) }, { headers });
    }
    const needs = items.filter((i) => i.needsRepair);
    return NextResponse.json({ checkedAt: new Date().toISOString(), cancelled: items.length, clean: items.length - needs.length, needsRepair: needs }, { headers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'The check could not run.' }, { status: 502, headers });
  }
}

type RepairItem = { sheet: 'Planner' | 'Project'; id: string; expectedTaskIds: string[] };
export async function POST(request: Request) {
  try {
    const who = await owner(); if (who.error) return who.error;
    const body = await request.json() as { requestId?: string; items?: RepairItem[] };
    const requestId = String(body.requestId || '');
    if (!/^[A-Za-z0-9-]{8,80}$/.test(requestId)) return NextResponse.json({ error: 'A request ID is required.' }, { status: 400 });
    const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
    if (!items.length || items.some((i) => !['Planner', 'Project'].includes(i?.sheet) || !i.id || !Array.isArray(i.expectedTaskIds))) return NextResponse.json({ error: 'Choose items from the dry run.' }, { status: 400 });
    const actor = { email: who.user.email, name: who.user.fullName || who.user.displayName || who.user.email };
    const plans = await import('@/lib/studio/publishing/plan-service');
    const { evaluateAfterWrite } = await import('@/lib/approvals/engine');
    const results = [];
    for (const item of items) {
      let cancelled: string[] = [], contentIds: string[] = [];
      try {
        if (item.expectedTaskIds.length) {
          const r = await call({ action: 'v4.cancelOpenLinkedTasks', sheet: item.sheet, id: item.id, expectedTaskIds: item.expectedTaskIds, requestId: requestId + ':' + item.sheet + ':' + item.id, actorEmail: actor.email, actorName: actor.name }, 1) as { cancelledTaskIds?: string[]; cancelledContentIds?: string[] };
          cancelled = r.cancelledTaskIds || []; contentIds = r.cancelledContentIds || [];
        }
      } catch (error) {
        results.push({ sheet: item.sheet, id: item.id, ok: false, cancelledTaskIds: [], error: error instanceof Error ? error.message : 'Not repaired.' });
        continue;
      }
      // Approval steps and the publishing queue: the record itself and every content item whose tasks changed.
      if (item.sheet === 'Project' && !contentIds.length) {
        const { data } = await report(actor.email).catch(() => ({ data: null as Dataset | null }));
        if (data) contentIds = (data.tables.Planner?.rows || []).filter((r) => contentProjectId(data, r) === item.id).map((r) => r.id);
      }
      const settled = await settleCancellation(item.sheet, item.id, contentIds, {
        approvals: (sheet, id) => evaluateAfterWrite({ sheet, id }, actor.email),
        hasPlans: (id) => plans.hasPlans(id),
        plans: (id) => plans.evaluateContentPlans(id, actor.email),
      });
      results.push({ sheet: item.sheet, id: item.id, ok: !settled.failed.length, cancelledTaskIds: cancelled, settled: settled.settled, ...(settled.failed.length ? { error: 'Tasks are cancelled. Follow-up checks did not finish for ' + settled.failed.map((f) => f.id + ' (' + f.error + ')').join(', ') + '. Run the repair again.' } : {}) });
    }
    // What is still open afterwards, from a fresh read: the repair never reports success it cannot show.
    const after = await report(actor.email).then((r) => new Map<string, CancelledItem>(r.items.map((i) => [i.id, i]))).catch(() => null);
    const final = results.map((r) => ({ ...r, remaining: after ? (after.get(r.id)?.needsRepair ? { openTasks: after.get(r.id)!.openTasks.length, openApprovals: after.get(r.id)!.openApprovals.length, pendingPublishing: after.get(r.id)!.pendingPublishing } : null) : 'unknown' }));
    return NextResponse.json({ ok: final.every((r) => r.ok && r.remaining === null), results: final }, { headers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'The repair could not run.' }, { status: 502, headers });
  }
}
