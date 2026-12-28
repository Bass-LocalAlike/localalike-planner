"use client";
// Project workspace for people who reach one or more projects through a project grant.
// It is the shared Studio: same toolbar, calendar, list, timeline, cards, New Record and record editors.
// The server (/api/studio with ?project=) narrows records to the project and enforces the person's access.
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import StudioPage from "../studio-page";
import WorkspaceOpening from "@/app/workspace-opening";
import { Button } from "@/components/ui/button";
import type { WorkspaceAccess } from "@/lib/workspace-access";

type Grant = { levels?: Record<string, string> };
export default function ProjectWorkspace() {
  const [projects, setProjects] = useState<string[]>([]),
    [names, setNames] = useState<Record<string, string>>({}),
    [project, setProject] = useState(""),
    [staff, setStaff] = useState(false),
    [kpis, setKpis] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      id = params.get("project");
    void fetch("/api/me", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error("Sign in to open a project.");
        const me = (await r.json()) as WorkspaceAccess & { editorProjectNames?: Record<string, string>; editorAccess?: Record<string, Grant> };
        const list = me.editorProjects || [],
          selected = id || list[0];
        if (selected && (me.role === "owner" || me.role === "admin" || (me.ownedProjects || []).includes(selected))) {
          location.replace("/studio?types=Projects&project=" + encodeURIComponent(selected) + (params.get("item") ? "&item=" + encodeURIComponent(params.get("item")!) : ""));
          return;
        }
        if (!selected || !list.includes(selected)) throw Error("This project is unavailable for your account.");
        if (!id) history.replaceState(null, "", "?project=" + encodeURIComponent(selected) + (params.get("item") ? "&item=" + encodeURIComponent(params.get("item")!) : ""));
        setStaff(Object.entries(me.permissions || {}).some(([k, v]) => k !== "overview" && (v === "read" || v === "edit")));
        setProjects(list);
        setNames(me.editorProjectNames || {});
        setKpis((me.editorAccess?.[selected]?.levels?.kpis || "hide") !== "hide");
        setProject(selected);
      })
      .catch((e) => setMessage(e instanceof Error ? e.message : "Unable to open the project."));
  }, []);
  return (
    <main className="h-dvh overflow-auto bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
        <img src="/site-assets/favicon.png" width="34" height="34" alt="Local Alike" />
        <strong>Studio</strong>
        {projects.length > 1 ? (
          <select
            aria-label="Switch project"
            className="rounded-md border bg-background px-2 py-1 text-sm"
            value={project}
            onChange={(e) => location.assign("/studio/project?project=" + encodeURIComponent(e.target.value))}
          >
            {projects.map((p) => (
              <option key={p} value={p}>
                {names[p] || p}
              </option>
            ))}
          </select>
        ) : (
          project && <span className="text-sm text-muted-foreground">{names[project] || project}</span>
        )}
        {staff && <a className="text-sm" href="/">Back Office</a>}
        <Button className="ml-auto" variant="ghost" onClick={() => void signOut({ callbackUrl: "/sign-in" })}>
          Sign out
        </Button>
      </header>
      <div className="p-3 md:p-6">
        {message ? (
          <div role="alert" className="grid gap-3">
            <p>{message}</p>
            <Button className="w-fit" onClick={() => location.reload()}>Retry</Button>
          </div>
        ) : project ? (
          <StudioPage key={project} projectMember={{ kpis }} projectContext={{ kind: "Projects", id: project, all: false }} />
        ) : (
          <WorkspaceOpening variant="content" />
        )}
      </div>
    </main>
  );
}
