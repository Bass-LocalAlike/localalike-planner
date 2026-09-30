"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type SalesPipelineRow = { row: number; values: Record<string, string> };

const ITINERARY_FIELDS = ["Itin: Brief", "Project Owner", "Itin: Proceed by", "Itin: Status", "Itin: Deadline", "Itin: OP's Link", "Itin: Final Link", "Price Brief"];
const TRANSFER_FIELDS = ["Project", "Client", "Customer's Type", "Segment", "Final Itinerary Link", "Itin Proceed by", "Project Owner", "Travel Date", "No. of Travellers", "Project Value", "Project Value (excl VAT)", "VAT", "1% or 3% WHT", "Deposit 5% (Incld VAT)", "Cost", "Working Period", "Working Length"];
const FORMULA_FIELDS = ["AMT after WHT 3%", "Project Value (excld VAT/WHT)", "Profit", "Profit Margin %", "Quarter", "Year"];

type ActionResult = {
  ok?: boolean;
  error?: string;
  duplicate?: boolean;
  alreadyExists?: boolean;
  exists?: boolean;
  moved?: boolean;
  alreadyInWinning?: boolean;
  item?: SalesPipelineRow;
  values?: Record<string, string>;
  fields?: Record<string, string>;
  preview?: Record<string, unknown>;
  data?: Record<string, unknown>;
};

type Props = {
  editing: SalesPipelineRow | null;
  draft: Record<string, string>;
  formFields: string[];
  canEdit: boolean;
  isWinning: boolean;
  saving: boolean;
  requester?: string;
  onDraftChange: (next: Record<string, string>) => void;
  onClose: () => void;
  onSave: () => void;
  onRecordUpdated: (item: SalesPipelineRow) => void;
  onRefresh: () => Promise<void>;
};

function validLink(value?: string) {
  try {
    const url = new URL(value || "");
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isDuplicate(result: ActionResult) {
  const nested = [result.preview, result.data].filter(Boolean) as Record<string, unknown>[];
  return Boolean(result.duplicate || result.alreadyExists || result.alreadyInWinning || result.exists || result.moved || nested.some((value) => value.duplicate || value.alreadyExists || value.alreadyInWinning || value.exists || value.moved || value.alreadyMoved));
}

function previewValues(result: ActionResult, pipeline: Record<string, string>) {
  const collected: Record<string, string> = {};
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === "string" || typeof entry === "number") collected[key] = String(entry);
      else collect(entry);
    }
  };
  collect(result.preview);
  collect(result.data);
  const review = ((result as ActionResult & { review?: Record<string, string> }).review || {}) as Record<string, string>;
  const direct = result.values || result.fields || {};
  return {
    Project: pipeline["Project / Inquiry"] || "",
    Client: pipeline.Client || "",
    "Customer's Type": pipeline["Customer's Type"] || "",
    Segment: pipeline.Segment || "",
    "Final Itinerary Link": pipeline["Itin: Final Link"] || "",
    "Itin Proceed by": pipeline["Itin: Proceed by"] || "",
    "Project Owner": pipeline["Project Owner"] || "",
    "Travel Date": pipeline["Travel Date"] || "",
    "No. of Travellers": pipeline["No. of Travellers"] || "",
    "Project Value": pipeline["Project Value"] || "",
    "Project Value (excl VAT)": pipeline["Project Value (excl VAT)"] || "",
    VAT: pipeline.VAT || "",
    "1% or 3% WHT": pipeline["1% or 3% WHT"] || "",
    "Deposit 5% (Incld VAT)": pipeline["Deposit 5% (Incld VAT)"] || "",
    Cost: pipeline.Cost || "",
    "Working Period": pipeline["Working Period"] || "",
    "Working Length": pipeline["Working Length"] || "",
    ...direct,
    ...collected,
    Project: review.project ?? collected.Project ?? pipeline["Project / Inquiry"] ?? "",
    Client: review.client ?? collected.Client ?? pipeline.Client ?? "",
    "Customer's Type": review.customerType ?? collected["Customer's Type"] ?? pipeline["Customer's Type"] ?? "",
    Segment: review.segment ?? collected.Segment ?? pipeline.Segment ?? "",
    "Final Itinerary Link": review.finalItineraryLink ?? collected["Final Itinerary Link"] ?? pipeline["Itin: Final Link"] ?? "",
    "Itin Proceed by": review.itinProceedBy ?? collected["Itin Proceed by"] ?? pipeline["Itin: Proceed by"] ?? "",
    "Project Owner": review.projectOwner ?? collected["Project Owner"] ?? pipeline["Project Owner"] ?? "",
    "Travel Date": review.travelDate ?? collected["Travel Date"] ?? pipeline["Travel Date"] ?? "",
    Quarter: review.quarter ?? collected.Quarter ?? "",
    Year: review.year ?? collected.Year ?? "",
    "No. of Travellers": review.noOfTravellers ?? collected["No. of Travellers"] ?? pipeline["No. of Travellers"] ?? "",
    "Project Value": review.projectValue ?? collected["Project Value"] ?? pipeline["Project Value"] ?? "",
    "Project Value (excl VAT)": review.projectValueExclVat ?? collected["Project Value (excl VAT)"] ?? pipeline["Project Value (excl VAT)"] ?? "",
    VAT: review.vat ?? collected.VAT ?? pipeline.VAT ?? "",
    "1% or 3% WHT": review.wht ?? collected["1% or 3% WHT"] ?? pipeline["1% or 3% WHT"] ?? "",
    "Deposit 5% (Incld VAT)": review.deposit ?? collected["Deposit 5% (Incld VAT)"] ?? pipeline["Deposit 5% (Incld VAT)"] ?? "",
    Cost: review.cost ?? collected.Cost ?? pipeline.Cost ?? "",
    "Working Period": review.workingPeriod ?? collected["Working Period"] ?? pipeline["Working Period"] ?? "",
    "Working Length": review.workingLength ?? collected["Working Length"] ?? pipeline["Working Length"] ?? "",
  };
}

export default function PipelineDialogs({ editing, draft, formFields, canEdit, isWinning, saving, requester, onDraftChange, onClose, onSave, onRecordUpdated, onRefresh }: Props) {
  const [itineraryOpen, setItineraryOpen] = useState(false);
  const [itineraryDraft, setItineraryDraft] = useState<Record<string, string>>({});
  const [savingItinerary, setSavingItinerary] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveLoading, setMoveLoading] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveDraft, setMoveDraft] = useState<Record<string, string>>({});
  const [moved, setMoved] = useState(false);
  const values = useMemo(() => editing?.values || {}, [editing]);
  const itineraryStatus = String(values["Itin: Status"] || draft["Itin: Status"] || "").trim();
  const finalLink = draft["Itin: Final Link"] || values["Itin: Final Link"] || "";

  const itineraryReview = useMemo(() => [
    ["Project / Inquiry", draft["Project / Inquiry"] || values["Project / Inquiry"]],
    ["Client", draft.Client || values.Client],
    ["Requirement", draft.Requirement || values.Requirement],
    ["Travel Date", draft["Travel Date"] || values["Travel Date"]],
  ], [draft, values]);

  function openItinerary() {
    const next = Object.fromEntries(ITINERARY_FIELDS.map((field) => [field, draft[field] ?? values[field] ?? ""]));
    if (!next["Project Owner"] && requester) next["Project Owner"] = requester;
    if (!next["Itin: Status"]) next["Itin: Status"] = "Requested";
    setItineraryDraft(next);
    setItineraryOpen(true);
  }

  async function saveItinerary() {
    if (!editing || savingItinerary) return;
    setSavingItinerary(true);
    try {
      const changes = Object.fromEntries(ITINERARY_FIELDS.map((field) => [field, itineraryDraft[field] || ""]));
      const response = await fetch("/api/sales-pipeline", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ row: editing.row, changes }) });
      const result = await response.json() as ActionResult;
      if (!response.ok || !result.item) throw new Error(result.error || "Sales 2026 did not confirm the itinerary request.");
      onRecordUpdated(result.item);
      onDraftChange({ ...draft, ...result.item.values });
      setItineraryOpen(false);
      toast.success(itineraryStatus ? "Itinerary request updated" : "Itinerary requested", { description: `Sales 2026 confirmed row ${editing.row}.` });
    } catch (error) {
      toast.error("Couldn’t save itinerary request", { description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setSavingItinerary(false);
    }
  }

  async function openMoveReview() {
    if (!editing || moveLoading || moved) return;
    setMoveLoading(true);
    try {
      const response = await fetch("/api/sales-pipeline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "getMoveToWinningPreview", row: editing.row }) });
      const result = await response.json() as ActionResult;
      if (!response.ok || result.error) throw new Error(result.error || "Unable to prepare the Winning Tour review.");
      if (isDuplicate(result)) {
        setMoved(true);
        toast.success("Already moved to Winning", { description: "The existing Winning Tour record was found." });
        return;
      }
      setMoveDraft(previewValues(result, { ...values, ...draft }));
      setMoveOpen(true);
    } catch (error) {
      toast.error("Couldn’t prepare the move", { description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setMoveLoading(false);
    }
  }

  async function confirmMove() {
    if (!editing || moving) return;
    if (!String(moveDraft["Contract Status"] || "").trim()) {
      toast.error("Contract Status is required");
      return;
    }
    setMoving(true);
    try {
      const confirmedValues = { contractStatus: moveDraft["Contract Status"] || "", bookingRef: moveDraft["Booking Ref"] || "", tourFolderLink: moveDraft["Tour Folder Link"] || "", payment1: moveDraft["Payment 1"] || "", payment2: moveDraft["Payment 2"] || "", payment3: moveDraft["Payment 3"] || "", payment4: moveDraft["Payment 4"] || "", projectValue: moveDraft["Project Value"] || "", cost: moveDraft.Cost || "", workingPeriod: moveDraft["Working Period"] || "", workingLength: moveDraft["Working Length"] || "" };
      const response = await fetch("/api/sales-pipeline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "moveToWinning", row: editing.row, ...confirmedValues }) });
      const result = await response.json() as ActionResult;
      if (isDuplicate(result)) {
        setMoved(true);
        setMoveOpen(false);
        await onRefresh();
        toast.success("Already moved to Winning", { description: "The existing Winning Tour record was kept." });
        return;
      }
      if (!response.ok || result.error || result.ok === false) throw new Error(result.error || "Sales 2026 did not confirm the move.");
      setMoved(true);
      setMoveOpen(false);
      await onRefresh();
      toast.success("Moved to Winning", { description: "Sales 2026 confirmed the Winning Tour record." });
    } catch (error) {
      toast.error("Couldn’t move to Winning", { description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setMoving(false);
    }
  }

  return (
    <>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && !saving && onClose()}>
        <DialogContent className="sales-edit-dialog">
          <DialogHeader>
            <DialogTitle>{canEdit ? "Edit" : "View"} sales opportunity</DialogTitle>
            <DialogDescription>{canEdit ? `Changes save directly to Sales 2026 · ${isWinning ? "Winning" : "Pipeline"} Tour.` : "This account has view-only access."}</DialogDescription>
          </DialogHeader>
          <div className="sales-edit-grid">
            {formFields.map((field) => <label key={field}><span>{field}</span>{field === "Requirement" ? <Textarea disabled={!canEdit} value={draft[field] || ""} onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })} /> : <Input disabled={!canEdit} value={draft[field] || ""} onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })} />}</label>)}
          </div>
          {!isWinning && validLink(finalLink) && <a className="pipeline-view-itinerary" href={finalLink} target="_blank" rel="noreferrer"><ExternalLink /> View Itinerary</a>}
          <DialogFooter className="pipeline-edit-actions">
            {canEdit && <Button className="pipeline-primary-save" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>}
            {!isWinning && canEdit && <div className="itinerary-action">{itineraryStatus ? <><Button variant="outline" onClick={openItinerary}>{itineraryStatus}</Button><button className="adjust-itinerary" onClick={openItinerary}>Adjust Itinerary Request</button></> : <Button variant="outline" onClick={openItinerary}>Request Itinerary</Button>}</div>}
            {!isWinning && canEdit && <Button variant="outline" className={moved ? "move-complete" : ""} onClick={openMoveReview} disabled={moveLoading || moved}>{moved ? <><CheckCircle2 /> Moved to Winning</> : moveLoading ? <><Loader2 className="spin" /> Loading…</> : <><Trophy /> Move to Winning</>}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={itineraryOpen} onOpenChange={(open) => !savingItinerary && setItineraryOpen(open)}>
        <DialogContent className="pipeline-subdialog">
          <DialogHeader><DialogTitle>{itineraryStatus ? "Adjust Itinerary Request" : "Request Itinerary"}</DialogTitle><DialogDescription>Review the Pipeline item, then save the request to this same Sales 2026 row.</DialogDescription></DialogHeader>
          <section className="pipeline-review-summary">{itineraryReview.map(([label, value]) => <div key={label}><span>{label}</span><p>{value || "—"}</p></div>)}</section>
          <div className="pipeline-subdialog-grid">{ITINERARY_FIELDS.map((field) => <label key={field}><span>{field}</span>{field === "Itin: Brief" ? <Textarea value={itineraryDraft[field] || ""} onChange={(event) => setItineraryDraft((current) => ({ ...current, [field]: event.target.value }))} /> : <Input type={field === "Itin: Deadline" ? "date" : field.includes("Link") ? "url" : "text"} value={itineraryDraft[field] || ""} onChange={(event) => setItineraryDraft((current) => ({ ...current, [field]: event.target.value }))} />}</label>)}</div>
          <DialogFooter><Button variant="outline" onClick={() => setItineraryOpen(false)} disabled={savingItinerary}>Cancel</Button><Button onClick={saveItinerary} disabled={savingItinerary}>{savingItinerary ? "Saving…" : "Save Itinerary Request"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={moveOpen} onOpenChange={(open) => !moving && setMoveOpen(open)}>
        <DialogContent className="winning-review-dialog">
          <DialogHeader><DialogTitle>Move to Winning Tour</DialogTitle><DialogDescription>Review the latest information from Sales 2026 before confirming.</DialogDescription></DialogHeader>
          <div className="winning-review-scroll">
            <ReviewSection title="Tour Information" fields={["Project", "Client", "Customer's Type", "Segment", "Travel Date", "No. of Travellers"]} values={moveDraft} />
            <ReviewSection title="Itinerary" fields={["Final Itinerary Link", "Itin Proceed by", "Project Owner"]} values={moveDraft} />
            <EditSection title="Financial Information" fields={["Project Value", "Cost"]} values={moveDraft} onChange={setMoveDraft} />
            <EditSection title="Working Information" fields={["Working Period", "Working Length"]} values={moveDraft} onChange={setMoveDraft} />
            <EditSection title="Contract & Booking" fields={["Contract Status", "Booking Ref", "Tour Folder Link"]} values={moveDraft} onChange={setMoveDraft} required="Contract Status" />
            <EditSection title="Payment" fields={["Payment 1", "Payment 2", "Payment 3", "Payment 4"]} values={moveDraft} onChange={setMoveDraft} />
            <ReviewSection title="Transferred Financial Information" fields={TRANSFER_FIELDS.filter((field) => !["Project", "Client", "Customer's Type", "Segment", "Travel Date", "No. of Travellers", "Final Itinerary Link", "Itin Proceed by", "Project Owner", "Project Value", "Cost", "Working Period", "Working Length"].includes(field))} values={moveDraft} />
            <ReviewSection title="Formula-generated / read-only" fields={FORMULA_FIELDS} values={moveDraft} muted />
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setMoveOpen(false)} disabled={moving}>Cancel</Button><Button onClick={confirmMove} disabled={moving || !String(moveDraft["Contract Status"] || "").trim()}>{moving ? <><Loader2 className="spin" /> Moving…</> : "Confirm & Move to Winning"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReviewSection({ title, fields, values, muted = false }: { title: string; fields: string[]; values: Record<string, string>; muted?: boolean }) {
  const visible = fields.filter((field) => values[field]);
  if (!visible.length) return null;
  return <section className={`winning-review-section ${muted ? "read-only" : ""}`}><h3>{title}</h3><div>{visible.map((field) => <article key={field}><span>{field}</span><strong>{values[field]}</strong></article>)}</div></section>;
}

function EditSection({ title, fields, values, onChange, required }: { title: string; fields: string[]; values: Record<string, string>; onChange: (next: Record<string, string>) => void; required?: string }) {
  return <section className="winning-review-section editable"><h3>{title}</h3><div>{fields.map((field) => <label key={field}><span>{field}{required === field && " *"}</span><Input value={values[field] || ""} required={required === field} onChange={(event) => onChange({ ...values, [field]: event.target.value })} /></label>)}</div></section>;
}
