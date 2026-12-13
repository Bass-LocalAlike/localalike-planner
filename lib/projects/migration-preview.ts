import { initialCategoryCatalog, resolveProjectCategory } from './category-catalog';

type LegacyProject = { id: string; name: string; type: string; revision: number };
type LegacyContentLink = { id: string; projectReference: string };

/** Read-only rehearsal. The result is a proposal, never an instruction to apply writes. */
export function previewProjectMigration(projects: LegacyProject[], links: LegacyContentLink[]) {
  const ids = new Set<string>();
  const contentIds = new Set<string>();
  const names = new Map<string, LegacyProject[]>();
  const catalog = initialCategoryCatalog();
  for (const project of projects) {
    if (!project.id || ids.has(project.id)) throw Error('Project IDs must be present and unique.');
    if (!Number.isSafeInteger(project.revision) || project.revision < 0) throw Error('Project revision unavailable.');
    ids.add(project.id);
    const matches = names.get(project.name) ?? [];
    names.set(project.name, [...matches, project]);
  }
  return {
    mode: 'preview-only' as const,
    requiresApproval: true,
    projects: projects.map(project => {
      const resolved = resolveProjectCategory(project.type, undefined, catalog);
      return {
        ...project,
        proposedCategoryId: resolved.category?.id ?? null,
        classification: resolved.state,
        expectedRevision: project.revision,
      };
    }),
    links: links.map(link => {
      if (!link.id || contentIds.has(link.id)) throw Error('Content IDs must be present and unique.');
      contentIds.add(link.id);
      // Preserve exact references; do not guess by trimming, case-folding or fuzzy name matching.
      const candidates = new Set([
        ...(ids.has(link.projectReference) ? [link.projectReference] : []),
        ...(names.get(link.projectReference) ?? []).map(project => project.id),
      ]);
      return {
        ...link,
        proposedProjectId: candidates.size === 1 ? [...candidates][0] : null,
        state: !link.projectReference ? 'unassigned' : candidates.size === 1 ? 'resolved' : candidates.size > 1 ? 'ambiguous' : 'unresolved',
      };
    }),
  };
}
