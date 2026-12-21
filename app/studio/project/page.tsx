"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import StudioPage from "../studio-page";
import type { StudioData } from "../use-studio";
import RecordEditor, { FieldControl, type EditTarget } from "../record-editor";
import RecordPopup, { RecordPopupHeader } from "../record-popup";
import ProjectSetup from "@/app/projects/project-setup";
import ProjectTeam from "../project-team";
import WorkspaceOpening from "@/app/workspace-opening";
import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ProjectSectionSave } from "@/lib/studio/project-section-save";
import type { editorRecords } from "@/lib/projects/editor-policy";
import type { WorkspaceAccess } from "@/lib/workspace-access";
import { Settings2 } from "lucide-react";

type Rows = ReturnType<typeof editorRecords>;
const panels = {
  Timeline: "timeline",
  Partners: "links",
  Documents: "documents",
} as const;
const tabs = ["Details", "Team", "Timeline", "Partners", "Documents"] as const;
const noop = () => {};
// Only materialize allowlisted fields. Studio's global write and assignment paths stay disabled.
function adapt(rows: Rows): StudioData {
  const data: StudioData = {
    projectOnly: true,
    tables: {},
    permissions: {},
    completedStatuses: ["completed", "done", "posted"],
    syncedAt: new Date().toISOString(),
  };
  for (const source of ["Project", "Planner", "Tracker"] as const) {
    const records = rows.filter((r) => r.source === source);
    const headers = records[0]?.fields.map((f) => f.name) || [];
    if (source === "Planner") headers.push("Preference ID", "Prior/Status");
    if (source === "Tracker")
      headers.push("Related Record Type", "Content Reference / Planner Row");
    data.tables[source] = {
      sheet: source,
      schema: {
        headers,
        fields: headers.map((name, i) => ({
          name,
          column: i + 1,
          editable: source !== "Project" && !!records[0]?.fields[i]?.editable,
          options: records[0]?.fields[i]?.options,
          type: /date|deadline/i.test(name) ? "date" : "text",
        })),
      },
      rows: records.map((r, i) => ({
        id: r.id,
        row: i + 2,
        plan: r.plan,
        values: [
          ...r.fields.map((f) => f.value),
          ...(source === "Planner"
            ? [rows.find((x) => x.source === "Project")!.id, r.status || ""]
            : source === "Tracker"
              ? [r.parent?.type || "", r.parent?.id || ""]
              : []),
        ],
      })),
    };
    data.permissions[source] = { view: true, edit: false };
  }
  return data;
}
export default function ScopedStudio() {
  const [owned, setOwned] = useState<string[]>([]);
  const [grants, setGrants] = useState<string[]>([]),
    [staff, setStaff] = useState(false);
  const [project, setProject] = useState(""),
    [rows, setRows] = useState<Rows>([]),
    [message, setMessage] = useState("");
  const [row, setRow] = useState<Rows[number] | null>(null),
    [tab, setTab] = useState<(typeof tabs)[number]>("Details");
  const [changes, change] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  const section = useRef<ProjectSectionSave>(null);
  const data = useMemo(() => adapt(rows), [rows]);
  const parent = rows.find((r) => r.source === "Project" && r.id === project);
  async function load(id: string) {
    const response = await fetch(
      "/api/project-editor?project=" + encodeURIComponent(id),
      { cache: "no-store" },
    );
    if (!response.ok)
      throw Error("This project is unavailable for your account.");
    const { records } = (await response.json()) as { records: Rows };
    if (!records.some((r) => r.source === "Project" && r.id === id))
      throw Error("Project unavailable.");
    setRows(records);
    setTarget((current) =>
      current &&
      !records.some(
        (r) => r.source === current.source && r.id === current.record?.id,
      )
        ? null
        : current,
    );
    return records;
  }
  function failure(e: unknown) {
    setRows([]);
    setRow(null);
    setMessage(e instanceof Error ? e.message : "Unable to load project.");
  }
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("project");
    void fetch("/api/me", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error("Sign in to open a project.");
        const me = (await r.json()) as WorkspaceAccess;
        const projects = me.editorProjects || [],
          selected = id || projects[0];
        setOwned(me.ownedProjects || []);
        if (selected && me.role === "owner") {
          location.replace(
            "/studio?types=Projects&project=" + encodeURIComponent(selected),
          );
          return;
        }
        if (!selected || !projects.includes(selected))
          throw Error("This project is unavailable for your account.");
        setStaff(
          Object.values(me.permissions || {}).some(
            (v) => v === "read" || v === "edit",
          ),
        );
        setGrants(projects);
        setProject(selected);
        await load(selected);
      })
      .catch(failure);
  }, []);
  function open(record: Rows[number]) {
    setTab("Details");
    setRow(record);
    setDirty(false);
    change({});
    setMessage("");
  }
  const [target, setTarget] = useState<EditTarget | null>(null);
  function openStudio(next: EditTarget) {
    const item = rows.find(
      (r) => r.source === next.source && r.id === next.record?.id,
    );
    if (!item) return;
    if (item.source === "Project") {
      setTarget(null);
      open(item);
      return;
    }
    const record = data.tables[item.source]?.rows.find((r) => r.id === item.id);
    if (record)
      setTarget({
        source: item.source,
        record,
        tab:
          next.tab === "Creative" || next.tab === "Tasks"
            ? next.tab
            : undefined,
        focusTaskId: next.focusTaskId,
      });
  }
  async function saveScoped({
    sheet: source,
    id,
    changes: delta,
    expectedValues: expected,
  }: Record<string, unknown>) {
    if (
      !delta ||
      typeof delta !== "object" ||
      !rows.some((r) => r.source === source && r.id === id)
    )
      throw Error("Record unavailable.");
    const res = await fetch(
      "/api/project-editor?project=" + encodeURIComponent(project),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: source,
          id: id,
          changes: delta,
          expected,
        }),
      },
    );
    if (res.status === 403) {
      throw Error("Access unavailable.");
    }
    if (!res.ok)
      throw Error("Save failed. Reload and check the current record.");
    const saved = (await load(project)).find(
      (r) => r.source === source && r.id === id,
    );
    if (
      !saved ||
      Object.entries(delta).some(
        ([k, v]) => !saved.fields.some((f) => f.name === k && f.value === v),
      )
    )
      throw Error("Could not verify changes. Reload before retrying.");

    return {};
  }
  async function save() {
    if (!row || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (tab === "Details") {
        const expected = Object.fromEntries(
          row.fields.filter((f) => f.editable).map((f) => [f.name, f.value]),
        );
        const delta = Object.fromEntries(
          Object.entries(changes).filter(([key, v]) => expected[key] !== v),
        );
        if (!Object.keys(delta).length) {
          setMessage("No changes.");
          return;
        }
        await saveScoped({
          sheet: row.source,
          id: row.id,
          changes: delta,
          expectedValues: expected,
        });
      } else {
        if (!section.current) throw Error("Wait for this section to load.");
        await section.current.save();
      }
      setDirty(false);
      setRow(null);
      setMessage("Changes saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }
  const props = {
    projectId: project,
    kind: "Projects",
    saveRef: section,
    onDirtyChange: setDirty,
  };
  return (
    <main className="h-dvh overflow-auto bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
        <img
          src="/brand/back-office-icon.png"
          width="34"
          height="34"
          alt="Local Alike"
        />
        <strong>Studio</strong>
        {owned.includes(project) && (
          <a
            href={
              "/studio?types=Projects&project=" + encodeURIComponent(project)
            }
          >
            Project controls · KPIs & budget
          </a>
        )}
        {staff && <a href="/">Planner</a>}
        {grants.length > 1 && (
          <select
            aria-label="Switch project"
            value={project}
            onChange={(e) =>
              location.assign(
                "/studio/project?project=" + encodeURIComponent(e.target.value),
              )
            }
          >
            {grants.map((g, i) => (
              <option key={g} value={g}>
                {project === g ? parent?.title : "Project " + (i + 1)}
              </option>
            ))}
          </select>
        )}
        <Button
          className="ml-auto"
          variant="ghost"
          onClick={() => void signOut({ callbackUrl: "/sign-in" })}
        >
          Sign out
        </Button>
      </header>
      <div className="p-3 md:p-6">
        {!row && message && <p role="status">{message}</p>}
        {parent ? (
          <StudioPage
            projectContext={{ kind: "Projects", id: project, all: false }}
            projectAccess={{
              data,
              refresh: async () => {
                try {
                  await load(project);
                } catch (e) {
                  failure(e);
                }
              },
              open: openStudio,
              action: (
                <Button onClick={() => open(parent)}>
                  <Settings2 />
                  Project details
                </Button>
              ),
            }}
          />
        ) : !message ? (
          <WorkspaceOpening variant="content" />
        ) : (
          <Button onClick={() => location.reload()}>Retry</Button>
        )}
      </div>
      {target && (
        <RecordEditor
          key={project + ":" + target.source + ":" + target.record?.id}
          target={target}
          data={data}
          saveOverride={saveScoped}
          onClose={() => setTarget(null)}
          onOpen={openStudio}
          onSaved={async () => {
            /* saveScoped already reloads and verifies the record. */
          }}
        />
      )}
      {row?.source === "Project" && (
        <RecordPopup
          className="flex flex-col max-h-[90dvh]"
          onClose={() => {
            if (!busy && (!dirty || confirm("Discard unsaved changes?"))) {
              setMessage("");
              setRow(null);
            }
          }}
        >
          <RecordPopupHeader>
            <DialogTitle>
              {row.id} — {row.title}
            </DialogTitle>
          </RecordPopupHeader>
          {row.source === "Project" && (
            <nav className="flex flex-wrap gap-2">
              {tabs.map((t) => (
                <Button
                  key={t}
                  variant={tab === t ? "default" : "outline"}
                  disabled={busy || dirty}
                  onClick={() => {
                    setTab(t);
                    setMessage("");
                  }}
                >
                  {t}
                </Button>
              ))}
            </nav>
          )}
          <div className="min-h-0 overflow-auto p-4">
            {tab === "Team" ? (
              <ProjectTeam {...props} />
            ) : tab !== "Details" ? (
              <ProjectSetup
                key={tab}
                {...props}
                mode={panels[tab]}
                onSections={noop}
              />
            ) : (
              <div className="studio-form-grid">
                {row.fields.map((f, i) => (
                  <label key={f.name} className="grid gap-1 text-sm">
                    <span>{f.name}</span>
                    {!f.editable ? (
                      <span>{f.value || "—"}</span>
                    ) : (
                      <FieldControl
                        field={{
                          ...f,
                          column: i + 1,
                          type: /date|deadline/i.test(f.name) ? "date" : "text",
                        }}
                        current={changes[f.name] ?? f.value}
                        onChange={(v) => {
                          change((prev) => ({ ...prev, [f.name]: v }));
                          setDirty(true);
                        }}
                      />
                    )}
                  </label>
                ))}
              </div>
            )}
          </div>
          <footer className="flex items-center justify-end gap-3 border-t p-4">
            <span role="status">{message}</span>
            <Button disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </footer>
        </RecordPopup>
      )}
    </main>
  );
}
