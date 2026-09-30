"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, ClipboardPlus, LoaderCircle, Search, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ContentItem } from "../planner/types";

type CurrentUser = { email: string; displayName: string };
type Draft = { publishDate: string; priority: string; platform: string; type: string; topic: string; brief: string; rawAssetsLink: string; assignee: string };
type DraftKey = keyof Draft;

const emptyDraft: Draft = { publishDate: "", priority: "", platform: "", type: "", topic: "", brief: "", rawAssetsLink: "", assignee: "" };
const emailPattern = /^\S+@\S+\.\S+$/;
const requiredFields: Array<[DraftKey, string]> = [
  ["publishDate", "Publish Date / Deadline"], ["priority", "Priority"], ["platform", "Platform"],
  ["type", "Content Type"], ["topic", "Topic"], ["brief", "Brief"], ["assignee", "Assign To"],
];

type Props = {
  items: ContentItem[];
  currentUser: CurrentUser | null;
  canEdit: boolean;
  onCreated: (item: ContentItem) => void;
  onViewPlanner: (item: ContentItem) => void;
};

const unique = (values: Array<string | undefined>) => Array.from(new Set(values.map(value => value?.trim()).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b));

export default function AssignMarketingPage({ items, currentUser, canEdit, onCreated, onViewPlanner }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Partial<Record<DraftKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<ContentItem | null>(null);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const priorities = useMemo(() => unique(items.map(item => item.mark)), [items]);
  const initialStatus = useMemo(() => items.find(item => item.status.trim().toLowerCase() === "requested")?.status || "General", [items]);
  const platforms = useMemo(() => unique(items.map(item => item.platform)), [items]);
  const types = useMemo(() => unique(items.map(item => item.type)), [items]);
  const knownEmails = useMemo(() => unique([
    currentUser?.email,
    ...items.flatMap(item => [item.assignedBy, item.viewers || undefined]).flatMap(value => String(value || "").split(/[;,\s]+/)).filter(value => emailPattern.test(value)),
  ].map(value => value?.toLowerCase())), [currentUser, items]);
  const matchingEmails = useMemo(() => {
    const query = draft.assignee.trim().toLowerCase();
    return knownEmails.filter(email => !query || email.includes(query)).slice(0, 6);
  }, [draft.assignee, knownEmails]);

  const change = (field: DraftKey, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    if (errors[field]) setErrors(current => ({ ...current, [field]: undefined }));
    setCreated(null);
  };

  async function submit() {
    if (submitting) return;
    const nextErrors: Partial<Record<DraftKey, string>> = {};
    requiredFields.forEach(([field, label]) => { if (!draft[field].trim()) nextErrors[field] = `${label} is required.`; });
    if (draft.assignee && !emailPattern.test(draft.assignee.trim())) nextErrors.assignee = "Enter a valid email address.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      // The Planner Apps Script accepts only the next physical row. Refresh first so
      // concurrent submissions cannot reuse a stale row number.
      const latestResponse = await fetch("/api/planner", { cache: "no-store" });
      const latest = await latestResponse.json().catch(() => ({})) as { items?: ContentItem[]; error?: string };
      if (!latestResponse.ok || !latest.items) throw new Error(latest.error || "Couldn’t confirm the latest Planner row.");
      const row = Math.max(1, ...latest.items.map(item => item.row)) + 1;
      const status = latest.items.find(item => item.status.trim().toLowerCase() === "requested")?.status || initialStatus;
      const requestedBy = currentUser?.email || currentUser?.displayName || "Current dashboard user";
      const briefAndAssets = [draft.brief.trim(), draft.rawAssetsLink.trim() && `Raw assets: ${draft.rawAssetsLink.trim()}`].filter(Boolean).join("\n\n");
      const response = await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ row, changes: {
          date: draft.publishDate,
          mark: draft.priority,
          status,
          platform: draft.platform,
          type: draft.type,
          topic: draft.topic.trim(),
          briefLink: briefAndAssets,
          assignedBy: draft.assignee.trim().toLowerCase(),
          note: `Requested by: ${requestedBy}`,
        } }),
      });
      if (response.status === 401) { router.push("/signin-with-chatgpt?return_to=%2Fassign-marketing"); return; }
      const result = await response.json().catch(() => ({})) as { item?: ContentItem; row?: number; error?: string };
      if (!response.ok || result.row !== row || !result.item) throw new Error(result.error || "The Planner did not confirm the new request.");
      onCreated(result.item);
      setCreated(result.item);
      setDraft(emptyDraft);
      toast.success("Marketing request assigned successfully", { description: `Planner row ${row} was confirmed.` });
    } catch (reason) {
      toast.error("Couldn’t assign this request", { description: reason instanceof Error ? reason.message : "Your entries are still here. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  if (created) return <section className="assign-marketing-page"><div className="assign-success panel"><span><CheckCircle2 /></span><p className="eyebrow">Planner confirmed</p><h2>Marketing request assigned successfully</h2><p><strong>{created.topic}</strong> is now Planner row {created.row}, assigned to {created.assignedBy}.</p><div><Button onClick={() => onViewPlanner(created)}>View in Planner <ArrowRight /></Button><Button variant="outline" onClick={() => setCreated(null)}>Assign another request</Button></div></div></section>;

  return <section className="assign-marketing-page">
    <div className="assign-intro"><span className="assign-intro-icon"><ClipboardPlus /></span><div><span className="eyebrow">Marketing intake</span><h2>Create one clear request</h2><p>Your submission becomes a new item in the existing Content Planner. Marketing will manage the workflow there.</p></div></div>
    {!canEdit && <div className="assign-readonly panel">Your current role can view Planner items but cannot create a marketing request.</div>}
    <div className="assign-form-layout">
      <form className="assign-form" onSubmit={event => { event.preventDefault(); void submit(); }} noValidate>
        <section className="panel assign-section"><div className="assign-section-head"><span>1</span><div><h3>Schedule</h3><p>When is the content needed?</p></div></div><div className="assign-grid">
          <Field label="Publish Date / Deadline" error={errors.publishDate}><Input type="date" value={draft.publishDate} min="2020-01-01" onChange={event => change("publishDate", event.target.value)} aria-invalid={!!errors.publishDate}/></Field>
          <Field label="Priority" error={errors.priority}><Select value={draft.priority} onValueChange={value => change("priority", value)}><SelectTrigger aria-invalid={!!errors.priority}><SelectValue placeholder={priorities.length ? "Select Planner priority" : "No Planner priorities available"}/></SelectTrigger><SelectContent className="editor-select-menu">{priorities.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></Field>
        </div></section>
        <section className="panel assign-section"><div className="assign-section-head"><span>2</span><div><h3>Content</h3><p>What should Marketing create?</p></div></div><div className="assign-grid">
          <Field label="Platform" error={errors.platform}><Select value={draft.platform} onValueChange={value => change("platform", value)}><SelectTrigger aria-invalid={!!errors.platform}><SelectValue placeholder="Select platform"/></SelectTrigger><SelectContent className="editor-select-menu">{platforms.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Content Type" error={errors.type}><Select value={draft.type} onValueChange={value => change("type", value)}><SelectTrigger aria-invalid={!!errors.type}><SelectValue placeholder="Select content type"/></SelectTrigger><SelectContent className="editor-select-menu">{types.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></Field>
        </div><Field label="Topic" error={errors.topic}><Input value={draft.topic} onChange={event => change("topic", event.target.value)} placeholder="e.g. Agoda CSR Trip — Laem Phak Bia" aria-invalid={!!errors.topic}/></Field></section>
        <section className="panel assign-section"><div className="assign-section-head"><span>3</span><div><h3>Request details</h3><p>Give Marketing enough context to begin.</p></div></div>
          <Field label="Brief" error={errors.brief} helper="Explain the content, key message, must-have details, and expected output so Marketing can work without needing to ask for basic information again."><Textarea value={draft.brief} onChange={event => change("brief", event.target.value)} placeholder="What should Marketing communicate and create?" aria-invalid={!!errors.brief}/></Field>
          <Field label="Raw Assets Link" helper="Optional — Google Drive folder, photos, videos, copy, references, or project documents."><Input type="url" value={draft.rawAssetsLink} onChange={event => change("rawAssetsLink", event.target.value)} placeholder="https://drive.google.com/…"/></Field>
        </section>
        <section className="panel assign-section"><div className="assign-section-head"><span>4</span><div><h3>Assignment</h3><p>Who will own this request?</p></div></div>
          <Field label="Assign To" error={errors.assignee} helper="Type an email. You may select a known Planner email or enter a new valid address."><div className="assignee-combobox"><div className="assignee-input"><Search/><Input type="email" autoComplete="off" value={draft.assignee} onFocus={() => setAssigneeOpen(true)} onBlur={() => window.setTimeout(() => setAssigneeOpen(false), 120)} onChange={event => { change("assignee", event.target.value); setAssigneeOpen(true); }} placeholder="marketing@localalike.com" aria-invalid={!!errors.assignee} aria-autocomplete="list" aria-expanded={assigneeOpen}/></div>{assigneeOpen && matchingEmails.length > 0 && <div className="assignee-suggestions" role="listbox">{matchingEmails.map(email => <button type="button" role="option" aria-selected={draft.assignee.toLowerCase() === email} key={email} onMouseDown={event => event.preventDefault()} onClick={() => { change("assignee", email); setAssigneeOpen(false); }}><UserRound/><span>{email}</span></button>)}</div>}</div></Field>
          <Field label="Requested By"><div className="requested-by"><UserRound/><span><strong>{currentUser?.displayName || "Current dashboard user"}</strong><small>{currentUser?.email || "Identity supplied by the existing dashboard session"}</small></span></div></Field>
        </section>
        <div className="assign-submit"><div><strong>Creates one Content Planner item</strong><span>Initial status: {initialStatus} · No separate task database</span></div><Button type="submit" disabled={!canEdit || submitting}>{submitting ? <><LoaderCircle className="spin"/> Assigning…</> : <><ClipboardPlus/> Assign to Marketing</>}</Button></div>
      </form>
      <aside className="panel assign-summary"><span className="eyebrow">What happens next</span><ol><li><strong>Submit request</strong><span>Required details are validated.</span></li><li><strong>Create Planner item</strong><span>The existing Planner remains the source of truth.</span></li><li><strong>Marketing works in Planner</strong><span>The assignee can update status and production details.</span></li></ol></aside>
    </div>
  </section>;
}

function Field({ label, error, helper, children }: { label: string; error?: string; helper?: string; children: React.ReactNode }) {
  return <label className="assign-field"><span>{label}{requiredFields.some(([, name]) => name === label) && <b> *</b>}</span>{helper && <small>{helper}</small>}{children}{error && <em>{error}</em>}</label>;
}
