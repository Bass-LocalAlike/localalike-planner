"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { askConfirm } from "@/components/ui/ask";
import { Button } from "@/components/ui/button";
import { BUILT_IN, DEFAULT_SET, MAX_QUESTIONS, OWN_TRIPS, QUESTION_TYPES, hasOptions, type BuiltIn, type Question, type QuestionSet, type QuestionType, type Words } from "@/lib/website/trip-questions";
import type { SavedSet } from "@/lib/website/trip-questions-store";
import "./trip-questions.css";

type Reply = { set: SavedSet; copies?: { slug: string; count: number }[]; canEdit?: boolean; error?: string };
const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);
const option = () => ({ id: newId(), en: "", th: "" });
const blank = (): Question => ({ id: newId(), type: "short", label: { en: "", th: "" }, required: false, per: "booking" });
const nameOf = (slug: string) => (slug === DEFAULT_SET ? "Default questions" : slug === OWN_TRIPS ? "Trips made by Sales" : slug.replaceAll("-", " "));
async function call(url: string, body?: object): Promise<Reply> {
  const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const reply = (await response.json().catch(() => ({}))) as Reply;
  if (!response.ok || !reply.set) throw new Error(reply.error || "Try again.");
  return reply;
}

function Both({ label, value, onChange, max = 300 }: { label: string; value: Words; onChange: (value: Words) => void; max?: number }) {
  return <div className="tq-both">{(["en", "th"] as const).map((lang) => <label key={lang} className="wm-field"><span>{label} ({lang === "en" ? "English" : "Thai"})</span><input maxLength={max} lang={lang} value={value[lang]} onChange={(event) => onChange({ ...value, [lang]: event.target.value })}/></label>)}</div>;
}

function Card({ question: q, at, of, onChange, onMove, onCopy, onRemove }: { question: Question; at: number; of: number; onChange: (next: Question) => void; onMove: (by: number) => void; onCopy: () => void; onRemove: () => void }) {
  const options = q.options || [];
  const setType = (type: QuestionType) => { const { options: old, ...rest } = q; onChange({ ...rest, type, ...(hasOptions(type) ? { options: old?.length ? old : [option(), option()] } : {}) }); };
  return <li className="tq-card" aria-label={"Question " + (at + 1)}>
    <header><strong>Question {at + 1}</strong><div>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" disabled={!at} onClick={() => onMove(-1)}><ArrowUp/></Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" disabled={at === of - 1} onClick={() => onMove(1)}><ArrowDown/></Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Duplicate" onClick={onCopy}><Copy/></Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove" onClick={onRemove}><Trash2/></Button></div></header>
    <Both label="Question" value={q.label} onChange={(label) => onChange({ ...q, label })}/>
    <div className="tq-both">
      <label className="wm-field"><span>Kind of answer</span><select value={q.type} onChange={(event) => setType(event.target.value as QuestionType)}>{QUESTION_TYPES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="wm-field"><span>Ask</span><select value={q.per} onChange={(event) => onChange({ ...q, per: event.target.value === "person" ? "person" : "booking" })}><option value="booking">Once for the booking</option><option value="person">Every traveller</option></select></label>
    </div>
    {hasOptions(q.type) && <div className="tq-options"><span>Choices (English, Thai)</span>{options.map((item, index) => <div key={item.id} className="tq-option">
      <input aria-label={`Choice ${index + 1} in English`} placeholder="English" maxLength={160} value={item.en} onChange={(event) => onChange({ ...q, options: options.map((o) => (o.id === item.id ? { ...o, en: event.target.value } : o)) })}/>
      <input aria-label={`Choice ${index + 1} in Thai`} placeholder="ไทย" lang="th" maxLength={160} value={item.th} onChange={(event) => onChange({ ...q, options: options.map((o) => (o.id === item.id ? { ...o, th: event.target.value } : o)) })}/>
      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove choice ${index + 1}`} disabled={options.length < 3} onClick={() => onChange({ ...q, options: options.filter((o) => o.id !== item.id) })}><X/></Button></div>)}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...q, options: [...options, option()] })}><Plus/> Add a choice</Button></div>}
    {q.help ? <Both label="Hint" value={q.help} onChange={(help) => onChange({ ...q, help })}/> : <button type="button" className="tq-link" onClick={() => onChange({ ...q, help: { en: "", th: "" } })}>Add a hint</button>}
    <label className="wm-check"><input type="checkbox" checked={q.required} onChange={(event) => onChange({ ...q, required: event.target.checked })}/> They have to answer this</label>
  </li>;
}

/** The questions travellers answer after paying, built like an online form. Saved on their own, apart from the program. */
export default function TripQuestions({ slug, onDirty }: { slug: string; onDirty?: (dirty: boolean) => void }) {
  const [target, setTarget] = useState(slug), [saved, setSaved] = useState<SavedSet | null>(null), [draft, setDraft] = useState<QuestionSet>({ questions: [], hide: [] });
  const [copies, setCopies] = useState<{ slug: string; count: number }[]>([]), [canEdit, setCanEdit] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false);
  const mark = useCallback((value: boolean) => { setDirty(value); onDirty?.(value); }, [onDirty]);
  const show = useCallback((set: SavedSet) => { setSaved(set); setDraft({ questions: set.questions, hide: set.hide }); mark(false); }, [mark]);
  const load = useCallback(() => {
    let live = true; setError(""); setSaved(null);
    void call("/api/website/questions?slug=" + encodeURIComponent(target)).then((reply) => { if (!live) return; show(reply.set); setCopies(reply.copies || []); setCanEdit(!!reply.canEdit); }, (problem) => { if (live) setError(problem instanceof Error ? problem.message : "Try again."); });
    return () => { live = false; };
  }, [target, show]);
  useEffect(load, [load]);
  const change = (next: Partial<QuestionSet>) => { setDraft((now) => ({ ...now, ...next })); mark(true); };
  const edit = (questions: Question[]) => change({ questions });
  const discard = async () => !dirty || (await askConfirm("You haven't saved your changes. Leave without saving?", "Discard changes", true));
  async function choose(next: string) { if (next !== target && await discard()) setTarget(next); }
  async function send(body: object, done: string) {
    setBusy(true);
    try { show((await call("/api/website/questions", { slug: target, revision: saved?.revision || 0, ...body })).set); toast.success(done); }
    catch (problem) { toast.error("Not saved", { description: problem instanceof Error ? problem.message : "Try again." }); }
    finally { setBusy(false); }
  }
  async function copyFrom(from: string) {
    if (!from) return;
    try {
      const { set } = await call("/api/website/questions?slug=" + encodeURIComponent(from)), room = MAX_QUESTIONS - draft.questions.length;
      // New ids: the copies are this trip's own questions from here on.
      edit([...draft.questions, ...set.questions.slice(0, room).map((q) => ({ ...q, id: newId(), ...(q.options ? { options: q.options.map((o) => ({ ...o, id: newId() })) } : {}) }))]);
      toast.success(`${Math.min(room, set.questions.length)} questions added. Save to keep them.`);
    } catch (problem) { toast.error("Not copied", { description: problem instanceof Error ? problem.message : "Try again." }); }
  }
  const move = (at: number, by: number) => { const next = [...draft.questions], [item] = next.splice(at, 1); next.splice(at + by, 0, item); edit(next); };
  const toggle = (key: BuiltIn, asked: boolean) => change({ hide: asked ? draft.hide.filter((item) => item !== key) : [...draft.hide, key] });
  const targets = [[slug, "This trip"], [DEFAULT_SET, "Default for all trips"], [OWN_TRIPS, "Trips made by Sales"]] as const;
  return <section className="tq website-manager" aria-label="Traveller questions">
    <div className="wp-seg" role="group" aria-label="Questions of">{targets.map(([key, label]) => <button key={key} type="button" className={target === key ? "active" : ""} aria-pressed={target === key} onClick={() => void choose(key)}>{label}</button>)}</div>
    {error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={load}>Try again</Button></div> : !saved ? <p className="wm-hint" role="status">Loading questions…</p> : <>
      <p className="wm-hint">{target === DEFAULT_SET ? "Every trip asks these, unless it has its own questions." : saved.own ? "Travellers answer these after they pay." : "This is using the default questions. Change anything and save, and it gets its own set."}</p>
      <fieldset className="tq-form" disabled={!canEdit || busy}>
        <div className="tq-card"><strong>We always ask for name, email and phone. What else?</strong><div className="tq-built">{BUILT_IN.map(([key, label]) => <label key={key} className="wm-check"><input type="checkbox" checked={!draft.hide.includes(key)} onChange={(event) => toggle(key, event.target.checked)}/> {label}</label>)}</div></div>
        <ol>{draft.questions.map((q, at) => <Card key={q.id} question={q} at={at} of={draft.questions.length} onChange={(next) => edit(draft.questions.map((item) => (item.id === q.id ? next : item)))} onMove={(by) => move(at, by)}
          onCopy={() => edit([...draft.questions.slice(0, at + 1), { ...q, id: newId(), ...(q.options ? { options: q.options.map((o) => ({ ...o, id: newId() })) } : {}) }, ...draft.questions.slice(at + 1)])} onRemove={() => edit(draft.questions.filter((item) => item.id !== q.id))}/>)}</ol>
        <div className="tq-add"><Button type="button" variant="outline" disabled={draft.questions.length >= MAX_QUESTIONS} onClick={() => edit([...draft.questions, blank()])}><Plus/> Add a question</Button>
          {!!copies.length && <select aria-label="Copy questions from" value="" onChange={(event) => void copyFrom(event.target.value)}><option value="">Copy questions from…</option>{copies.map((item) => <option key={item.slug} value={item.slug}>{nameOf(item.slug)} ({item.count})</option>)}</select>}</div>
      </fieldset>
      {canEdit ? <footer className="tq-foot">{saved.own && target !== DEFAULT_SET && <Button type="button" variant="ghost" disabled={busy} onClick={async () => { if (await askConfirm("Go back to the default questions? The questions made for this trip will be removed. Answers people have already sent are kept.", "Use the default", true)) void send({ action: "reset" }, "Uses the default questions"); }}>Use the default</Button>}
        <Button type="button" disabled={busy || !dirty} onClick={() => void send({ action: "save", set: draft }, "Questions saved")}>{busy ? "Saving…" : "Save questions"}</Button></footer> : <p className="wm-hint">View only</p>}
    </>}
  </section>;
}
