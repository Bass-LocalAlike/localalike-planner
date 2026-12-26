import { toast } from "sonner";

// What happened to the Project after "Add to Sales" (Stage 3). Skips are quiet unless they need someone.
export type ProjectResult = { projectId: string; created: boolean; kind: string } | { skipped: string } | { warning: string } | null | undefined;

export function showProjectResult(project: ProjectResult) {
  if (!project) return;
  if ("warning" in project) { toast.warning(project.warning, { duration: 12000 }); return; }
  if ("skipped" in project) {
    if (/cannot create Projects|No departure/.test(project.skipped)) toast.info(project.skipped, { duration: 8000 });
    return;
  }
  const open = { label: "Open", onClick: () => { location.href = project.kind === "join" ? "/programs/departures" : "/studio?item=" + encodeURIComponent("Project:" + project.projectId); } };
  if (project.kind === "join") toast.success(`Counted in the departure ${project.projectId}.`, { action: open });
  else toast.success(project.created ? `Created Project ${project.projectId}.` : `Linked to Project ${project.projectId}.`, { action: open });
}
