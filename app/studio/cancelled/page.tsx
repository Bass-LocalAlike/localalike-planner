"use client";
// Cancelled work check (owner only): a read-only dry run of cancelled content and projects that still have open
// linked tasks, approval steps or publishing jobs, a check of named items (to tell a stale screen from real open
// work), and a repair of the reviewed items. The server re-checks everything; this page only shows and sends.
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Task = { id: string; title: string; status: string; stage: string; deadline: string; owner: string; overdue: boolean; ai: boolean; approval: boolean; content?: string };
type Item = { sheet: "Planner" | "Project"; id: string; title: string; openTasks: Task[]; openApprovals: Array<{ task: string; title: string; state: string }>; pendingPublishing: number; needsRepair: boolean; verdict?: string; note?: string };
type Dry = { checkedAt: string; cancelled: number; clean: number; needsRepair: Item[] };
type Result = { sheet: string; id: string; ok: boolean; cancelledTaskIds: string[]; error?: string; remaining: null | "unknown" | { openTasks: number; openApprovals: number; pendingPublishing: number } };

const kind = (i: Item) => (i.sheet === "Planner" ? "Content" : "Project");
function ItemCard({ item, chosen, onChoose }: { item: Item; chosen?: boolean; onChoose?: (v: boolean) => void }) {
  return (
    <li className="grid gap-2 rounded-md border p-3">
      <label className="flex items-start gap-2">
        {onChoose && <input type="checkbox" className="mt-1" checked={!!chosen} onChange={(e) => onChoose(e.target.checked)} />}
        <span>
          <b>{item.id}</b> · {kind(item)} · {item.title}
          {item.verdict && <span className="block text-sm text-muted-foreground">{item.note}</span>}
        </span>
      </label>
      {item.openTasks.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {item.openTasks.map((t) => (
            <li key={t.id}>
              {t.id} · {t.title} · {t.status}
              {t.deadline && ` · due ${t.deadline}`}
              {t.overdue && <b className="text-destructive"> · overdue</b>}
              {t.ai && " · AI task"}
              {t.approval && " · approval step"}
              {t.content && ` · content ${t.content}`}
              {t.owner && ` · ${t.owner}`}
            </li>
          ))}
        </ul>
      )}
      {item.openApprovals.length > 0 && <p className="text-sm">Approval steps still open: {item.openApprovals.map((a) => `${a.title} (${a.state})`).join(", ")}</p>}
      {item.pendingPublishing > 0 && <p className="text-sm">Publishing jobs still active: {item.pendingPublishing}. Drafts that are already preparing are cancelled from the content’s Publishing tab.</p>}
      {!item.needsRepair && item.verdict && <p className="text-sm">Nothing open on the server.</p>}
    </li>
  );
}

export default function CancelledWorkCheck() {
  const [dry, setDry] = useState<Dry | null>(null),
    [named, setNamed] = useState<Item[] | null>(null),
    [ids, setIds] = useState(""),
    [chosen, setChosen] = useState<Record<string, boolean>>({}),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [results, setResults] = useState<Result[] | null>(null);
  const get = async (query = "") => {
    const r = await fetch("/api/studio/cancelled" + query, { cache: "no-store" });
    const body = (await r.json().catch(() => ({ error: "The check did not answer." }))) as { error?: string } & Record<string, unknown>;
    if (!r.ok) throw Error(body.error || "The check did not answer.");
    return body;
  };
  const runDry = async () => {
    setBusy("dry"); setError(""); setResults(null); setConfirm(false);
    try { const body = (await get()) as unknown as Dry; setDry(body); setChosen({}); } catch (e) { setError(e instanceof Error ? e.message : "The check could not run."); } finally { setBusy(""); }
  };
  const runNamed = async () => {
    setBusy("named"); setError("");
    try { const body = await get("?ids=" + encodeURIComponent(ids)); setNamed((body.named as Partial<Item>[]).map((n) => ({ openTasks: [], openApprovals: [], pendingPublishing: 0, needsRepair: false, sheet: "Planner", title: "", ...n }) as Item)); } catch (e) { setError(e instanceof Error ? e.message : "The check could not run."); } finally { setBusy(""); }
  };
  const selected = (dry?.needsRepair || []).filter((i) => chosen[i.sheet + ":" + i.id]);
  const repair = async () => {
    setBusy("repair"); setError("");
    try {
      const r = await fetch("/api/studio/cancelled", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: crypto.randomUUID(), items: selected.map((i) => ({ sheet: i.sheet, id: i.id, expectedTaskIds: i.openTasks.map((t) => t.id) })) }) });
      const body = (await r.json().catch(() => ({ error: "The repair did not answer. Run the dry run again before retrying." }))) as { error?: string; results?: Result[] };
      if (!r.ok) throw Error(body.error || "The repair did not answer.");
      setResults(body.results || []); setConfirm(false);
      setDry((await get()) as unknown as Dry); setChosen({});
    } catch (e) { setError(e instanceof Error ? e.message : "The repair could not run."); } finally { setBusy(""); }
  };
  return (
    <main className="min-h-dvh bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto grid max-w-3xl gap-6">
        <header className="grid gap-1">
          <Link className="text-sm" href="/studio">← Studio</Link>
          <h1 className="text-2xl font-semibold">Cancelled work check</h1>
          <p className="text-muted-foreground">Finds cancelled content and projects that still have open tasks, approval steps or publishing jobs. The dry run changes nothing.</p>
        </header>
        {error && <p role="alert" className="rounded-md border border-destructive p-3">{error}</p>}
        <section className="grid gap-3">
          <Button className="w-fit" onClick={() => void runDry()} disabled={!!busy}>{busy === "dry" ? "Checking…" : "Run dry run"}</Button>
          {dry && (
            <>
              <p>Checked {new Date(dry.checkedAt).toLocaleString()}: {dry.cancelled} cancelled items, {dry.clean} clean, <b>{dry.needsRepair.length} need repair</b>.</p>
              {dry.needsRepair.length > 0 && (
                <>
                  <ul className="grid gap-2">{dry.needsRepair.map((i) => <ItemCard key={i.sheet + i.id} item={i} chosen={chosen[i.sheet + ":" + i.id]} onChoose={(v) => setChosen({ ...chosen, [i.sheet + ":" + i.id]: v })} />)}</ul>
                  {!confirm ? (
                    <Button className="w-fit" variant="outline" disabled={!selected.length || !!busy} onClick={() => setConfirm(true)}>Repair {selected.length} selected…</Button>
                  ) : (
                    <div role="alertdialog" aria-label="Confirm repair" className="grid gap-2 rounded-md border p-3">
                      <p>Cancel exactly the {selected.reduce((n, i) => n + i.openTasks.length, 0)} open tasks listed for {selected.map((i) => i.id).join(", ")}, then close their approval steps and remove queued posts. Finished tasks, history and the items themselves stay as they are. If anything changed since this dry run, that item is refused and nothing is changed for it.</p>
                      <div className="flex gap-2">
                        <Button onClick={() => void repair()} disabled={!!busy}>{busy === "repair" ? "Repairing…" : "Repair"}</Button>
                        <Button variant="ghost" onClick={() => setConfirm(false)} disabled={!!busy}>Back</Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {results && (
            <ul className="grid gap-1 text-sm" aria-label="Repair results">
              {results.map((r) => (
                <li key={r.sheet + r.id}>
                  <b>{r.id}</b>: {r.ok && r.remaining === null ? `repaired, ${r.cancelledTaskIds.length} task${r.cancelledTaskIds.length === 1 ? "" : "s"} cancelled, nothing left open` : r.error || (r.remaining === "unknown" ? "repair sent, but the follow-up read failed. Run the dry run again." : "still open after repair. Run the dry run again.")}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">Check named items</h2>
          <p className="text-sm text-muted-foreground">Enter content or project IDs (for example M279). A clean item that a screen still shows with open or overdue tasks is a stale view: reload that screen.</p>
          <div className="flex gap-2">
            <input aria-label="Content or project IDs" className="flex-1 rounded-md border bg-background px-2 py-1" value={ids} onChange={(e) => setIds(e.target.value)} placeholder="M279, PRJ012" />
            <Button variant="outline" onClick={() => void runNamed()} disabled={!ids.trim() || !!busy}>{busy === "named" ? "Checking…" : "Check"}</Button>
          </div>
          {named && <ul className="grid gap-2">{named.map((i) => i.verdict === "not_cancelled" ? <li key={i.id} className="rounded-md border p-3"><b>{i.id}</b>: {i.note}</li> : <ItemCard key={i.sheet + i.id} item={i} />)}</ul>}
        </section>
      </div>
    </main>
  );
}
