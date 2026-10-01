"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type SalesPipelineRow = { row: number; values: Record<string, string> };

const ITINERARY_FIELDS = ["Itin: Brief", "Project Owner", "Itin: Proceed by", "Itin: Status", "Itin: Deadline", "Itin: OP's Link", "Itin: Final Link", "Price Brief"];
const TRANSFER_FIELDS = ["Project", "Client", "Customer's Type", "Segment", "Final Itinerary Link", "Itin Proceed by", "Project Owner", "Travel Date", "No. of Travellers", "Project Value", "Project Value (excl VAT)", "VAT", "1% or 3% WHT", "Deposit 5% (Incld VAT)", "Cost", "Working Period", "Working Length"];
const FORMULA_FIELDS = ["No.", "Quarter (by Booking)", "Quarter", "Project Value (excl VAT)", "VAT", "1% or 3% WHT", "AMT after WHT 3%", "Project Value (excld VAT/WHT)", "Profit", "Profit Margin %"];
const REQUIRED_WINNING_FIELDS = ["Customer's Type", "Segment", "Contract Status"];
const EMAIL_FIELDS = ["Project Owner", "Itin: Proceed by"];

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
  options?: Record<string, string[]>;
};

type Props = {
  editing: SalesPipelineRow | null;
  draft: Record<string, string>;
  formFields: string[];
  canEdit: boolean;
  isWinning: boolean;
  saving: boolean;
  requester?: string;
  options: Record<string, string[]>;
  emails: string[];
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
  return Boolean(result.duplicate || result.alreadyExists || result.alreadyInWinning || result.exists || nested.some((value) => value.duplicate || value.alreadyExists || value.alreadyInWinning || value.exists || value.alreadyMoved));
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
    "Booking Date": pipeline["Booking Date"] || "",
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
    "Booking Date": review.bookingDate ?? collected["Booking Date"] ?? pipeline["Booking Date"] ?? "",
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

export default function PipelineDialogs({ editing, draft, formFields, canEdit, isWinning, saving, requester, options, emails, onDraftChange, onClose, onSave, onRecordUpdated, onRefresh }: Props) {
  const [itineraryOpen, setItineraryOpen] = useState(false);
  const [itineraryDraft, setItineraryDraft] = useState<Record<string, string>>({});
  const [savingItinerary, setSavingItinerary] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveLoading, setMoveLoading] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveDraft, setMoveDraft] = useState<Record<string, string>>({});
  const [moveOptions, setMoveOptions] = useState<Record<string, string[]>>({});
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
    for (const field of EMAIL_FIELDS) {
      if (!/^\S+@\S+\.\S+$/.test(String(itineraryDraft[field] || "").trim())) {
        toast.error(`${field} requires a valid email address`);
        return;
      }
    }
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
      setMoveOptions(result.options || {});
      setMoveOpen(true);
    } catch (error) {
      toast.error("Couldn’t prepare the move", { description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setMoveLoading(false);
    }
  }

  async function confirmMove() {
    if (!editing || moving) return;
    const missing = ["Booking Date", "Travel Date", ...REQUIRED_WINNING_FIELDS].find(field => !String(moveDraft[field] || "").trim());
    if (missing) { toast.error(`${missing} is required`); return; }
    setMoving(true);
    try {
      const confirmedValues = { customerType: moveDraft["Customer's Type"] || "", segment: moveDraft.Segment || "", contractStatus: moveDraft["Contract Status"] || "", bookingDate: moveDraft["Booking Date"] || "", travelDate: moveDraft["Travel Date"] || "", bookingRef: moveDraft["Booking Ref"] || "", tourFolderLink: moveDraft["Tour Folder Link"] || "", payment1: moveDraft["Payment 1"] || "", payment2: moveDraft["Payment 2"] || "", payment3: moveDraft["Payment 3"] || "", payment4: moveDraft["Payment 4"] || "", projectValue: moveDraft["Project Value"] || "", cost: moveDraft.Cost || "", workingPeriod: moveDraft["Working Period"] || "", workingLength: moveDraft["Working Length"] || "" };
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
          <datalist id="sales-known-project-owners">{Array.from(new Set([...emails,...(options["Project Owner"]||[])])).map(email => <option key={email} value={email}/>)}</datalist>
          <div className="sales-edit-grid">
            {formFields.map((field) => <EditorField key={field} field={field} value={draft[field] || ""} disabled={!canEdit || (isWinning && FORMULA_FIELDS.includes(field))} options={options[field] || []} required={isWinning && REQUIRED_WINNING_FIELDS.includes(field)} onChange={value => onDraftChange({ ...draft, [field]: value })}/>)}
          </div>
          {isWinning && <WinningFinancialVisual values={draft}/>}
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
          <datalist id="pipeline-known-emails">{emails.map(email => <option key={email} value={email}/>)}</datalist>
          <div className="pipeline-subdialog-grid">{ITINERARY_FIELDS.map((field) => <label key={field}><span>{field}{EMAIL_FIELDS.includes(field) && " *"}</span>{field === "Itin: Deadline" && itineraryDraft[field] && <small className="deadline-countdown">{deadlineText(itineraryDraft[field])}</small>}{field === "Itin: Brief" ? <Textarea value={itineraryDraft[field] || ""} onChange={(event) => setItineraryDraft((current) => ({ ...current, [field]: event.target.value }))} /> : field === "Itin: Status" && (options[field] || []).length ? <Select value={itineraryDraft[field] || ""} onValueChange={value => setItineraryDraft(current => ({...current,[field]:value}))}><SelectTrigger><SelectValue placeholder="Select status"/></SelectTrigger><SelectContent className="sales-sort-menu">{options[field].map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select> : <Input required={EMAIL_FIELDS.includes(field)} list={EMAIL_FIELDS.includes(field)?"pipeline-known-emails":undefined} type={field === "Itin: Deadline" ? "date" : field.includes("Link") ? "url" : EMAIL_FIELDS.includes(field) ? "email" : "text"} value={itineraryDraft[field] || ""} onChange={(event) => setItineraryDraft((current) => ({ ...current, [field]: event.target.value }))} />}</label>)}</div>
          <DialogFooter><Button variant="outline" onClick={() => setItineraryOpen(false)} disabled={savingItinerary}>Cancel</Button><Button onClick={saveItinerary} disabled={savingItinerary}>{savingItinerary ? "Saving…" : "Save Itinerary Request"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={moveOpen} onOpenChange={(open) => !moving && setMoveOpen(open)}>
        <DialogContent className="winning-review-dialog">
          <DialogHeader><DialogTitle>Move to Winning Tour</DialogTitle><DialogDescription>Review the latest information from Sales 2026 before confirming.</DialogDescription></DialogHeader>
          <div className="winning-review-scroll">
            <ReviewSection title="Tour Information" fields={["Project", "Client", "No. of Travellers"]} values={moveDraft} />
            <EditSection title="Required move information" fields={["Booking Date", "Travel Date", "Customer's Type", "Segment", "Contract Status"]} values={moveDraft} onChange={setMoveDraft} requiredFields={["Booking Date", "Travel Date", "Customer's Type", "Segment", "Contract Status"]} options={moveOptions}/>
            <ReviewSection title="Itinerary" fields={["Final Itinerary Link", "Itin Proceed by", "Project Owner"]} values={moveDraft} />
            <EditSection title="Financial Information" fields={["Project Value", "Cost"]} values={moveDraft} onChange={setMoveDraft} />
            <EditSection title="Working Information" fields={["Working Period", "Working Length"]} values={moveDraft} onChange={setMoveDraft} />
            <EditSection title="Contract & Booking" fields={["Booking Ref", "Tour Folder Link"]} values={moveDraft} onChange={setMoveDraft} />
            <EditSection title="Payment" fields={["Payment 1", "Payment 2", "Payment 3", "Payment 4"]} values={moveDraft} onChange={setMoveDraft} />
            <ReviewSection title="Transferred Financial Information" fields={TRANSFER_FIELDS.filter((field) => !["Project", "Client", "Customer's Type", "Segment", "Travel Date", "No. of Travellers", "Final Itinerary Link", "Itin Proceed by", "Project Owner", "Project Value", "Cost", "Working Period", "Working Length"].includes(field))} values={moveDraft} />
            <ReviewSection title="Formula-generated / read-only" fields={FORMULA_FIELDS} values={moveDraft} muted />
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setMoveOpen(false)} disabled={moving}>Cancel</Button><Button onClick={confirmMove} disabled={moving || ["Booking Date", "Travel Date", ...REQUIRED_WINNING_FIELDS].some(field=>!String(moveDraft[field]||"").trim())}>{moving ? <><Loader2 className="spin" /> Moving…</> : "Confirm & Move to Winning"}</Button></DialogFooter>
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

function EditSection({ title, fields, values, onChange, requiredFields = [], options = {} }: { title: string; fields: string[]; values: Record<string, string>; onChange: (next: Record<string, string>) => void; requiredFields?: string[]; options?: Record<string,string[]> }) {
  return <section className="winning-review-section editable"><h3>{title}</h3><div>{fields.map((field) => <EditorField key={field} field={field} value={values[field]||""} options={options[field]||[]} required={requiredFields.includes(field)} onChange={value=>onChange({...values,[field]:value})}/>)}</div></section>;
}

function EditorField({field,value,onChange,disabled=false,options=[],required=false}:{field:string;value:string;onChange:(value:string)=>void;disabled?:boolean;options?:string[];required?:boolean}) {
  if (field === "Prioritize") return <label className="sales-field-full"><span>Prioritize</span><div className="priority-stars" role="radiogroup" aria-label="Prioritize">{[1,2,3,4,5].map(star=><button type="button" key={star} disabled={disabled} className={star<=Number(value.match(/[1-5]/)?.[0]||0)?"active":""} onClick={()=>onChange(String(star))} aria-label={`${star} star${star===1?"":"s"}`}>★</button>)}</div></label>;
  const dropdown = ["Customer's Type","Segment","Status","Contract Status","Itin: Status"].includes(field) && options.length>0;
  return <label className={field==="Requirement"?"sales-field-full":""}><span>{field}{required&&" *"}</span>{dropdown?<Select disabled={disabled} value={value} onValueChange={onChange}><SelectTrigger><SelectValue placeholder={`Select ${field}`}/></SelectTrigger><SelectContent className="sales-sort-menu">{options.map(option=><SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select>:field==="Requirement"?<Textarea disabled={disabled} value={value} onChange={event=>onChange(event.target.value)}/>:<Input disabled={disabled} list={field==="Project Owner"?"sales-known-project-owners":undefined} type={field==="Project Owner"?"email":field.includes("Date")?"date":"text"} value={value} onChange={event=>onChange(event.target.value)}/>}</label>;
}

function deadlineText(value:string) {
  const date=new Date(`${value}T12:00:00`);if(Number.isNaN(date.getTime()))return "";
  const today=new Date();today.setHours(0,0,0,0);date.setHours(0,0,0,0);const days=Math.round((date.getTime()-today.getTime())/86400000);
  return days<0?`${Math.abs(days)} day${Math.abs(days)===1?"":"s"} overdue`:days===0?"Due today":`${days} day${days===1?"":"s"} left`;
}

function WinningFinancialVisual({values}:{values:Record<string,string>}) {
  const amount=(field:string)=>Number(String(values[field]||"0").replace(/[^0-9.-]/g,""))||0;
  const revenue=amount("Project Value (excld VAT/WHT)")||amount("Project Value");
  const cost=amount("Cost"),profit=amount("Profit")||(revenue-cost),margin=amount("Profit Margin %")||(revenue?profit/revenue*100:0),max=Math.max(revenue,cost,Math.abs(profit),1);
  return <section className="winning-financial-visual"><div><span>Net project value</span><strong>{revenue.toLocaleString("en-US")}</strong><i><b style={{width:`${revenue/max*100}%`}}/></i></div><div><span>Cost</span><strong>{cost.toLocaleString("en-US")}</strong><i><b style={{width:`${cost/max*100}%`}}/></i></div><div className={profit<0?"negative":"positive"}><span>Profit</span><strong>{profit.toLocaleString("en-US")}</strong><i><b style={{width:`${Math.abs(profit)/max*100}%`}}/></i></div><div className="margin"><span>Profit margin</span><strong>{margin.toFixed(1)}%</strong></div></section>;
}
