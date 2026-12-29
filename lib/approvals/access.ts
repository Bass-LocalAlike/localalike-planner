import 'server-only';
import { isAdmin, directProjects, getProjectScope, ownedProjects, pageAccess } from '@/lib/access';
import { allowsProject } from '@/lib/project-access-policy';
import { projectGrant } from '@/lib/projects/function-access-store';
import { canChange, canSee } from '@/lib/projects/function-access';
import { contentProjectId } from '@/lib/studio/project-scope';
import type { Dataset } from '@/lib/studio/model';
import type { Approval } from './model';

export type RecordAccess = { view: boolean; manage: boolean; project: string; scoped: boolean };
/**
 * Who may see a record's approval steps and who may plan, send, reassign or cancel them.
 * Staff follow their department access; project collaborators follow their per-project levels.
 * Nothing here grants publishing authority: that stays with the Studio publishing rules.
 */
export async function recordAccess(email: string, data: Dataset, type: Approval['recordType'], id: string): Promise<RecordAccess> {
  const who = email.trim().toLowerCase();
  const table = data.tables[type === 'Content' ? 'Planner' : 'Project'];
  const row = table?.rows.find((r) => r.id === id);
  if (!row) return { view: false, manage: false, project: '', scoped: false };
  const project = type === 'Project' ? id : contentProjectId(data, row);
  if (await isAdmin(who)) return { view: true, manage: true, project, scoped: false };
  const tasks = await pageAccess(email, 'marketing.tasks');
  const staffView = type === 'Content'
    ? (await pageAccess(email, 'marketing.content_studio')).view
    : (await pageAccess(email, 'workspace.projects')).view || (await pageAccess(email, 'marketing.projects')).view;
  // An account limited to selected projects keeps the Projects page, so the staff rule covers it only inside those projects.
  if (staffView && allowsProject(await getProjectScope(email), project)) return { view: true, manage: tasks.edit || (type === 'Project' && (await pageAccess(email, 'workspace.projects')).edit), project, scoped: false };
  if (project && (await ownedProjects(email)).includes(project)) return { view: true, manage: true, project, scoped: true };
  if (project && (await directProjects(email)).includes(project)) {
    const grant = await projectGrant(email, project).catch(() => null);
    if (!grant || grant.expired) return { view: false, manage: false, project, scoped: true };
    const fn = type === 'Content' ? 'content' : 'details';
    return { view: canSee(grant.levels, fn) && canSee(grant.levels, 'tasks'), manage: canSee(grant.levels, fn) && canChange(grant.levels, 'tasks'), project, scoped: true };
  }
  return { view: false, manage: false, project, scoped: false };
}
