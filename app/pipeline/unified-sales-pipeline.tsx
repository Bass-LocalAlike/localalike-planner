"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, CheckCircle2, Eye, Filter, Plus, RefreshCw, Search, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type SalesPipelineRow = { row: number; values: Record<string, string> };
type Mode = "pipeline" | "winning";
type Duration = "rolling" | "month" | "quarter" | "previous-quarter" | "year" | "year-select" | "quarter-select" | "custom";

const OVERVIEW_FIELDS = ["Project / Inquiry", "Client", "Status", "Requirement", "AI Summary", "Project Owner", "Project Value", "Travel Date", "Folder", "No. of Travellers", "Customer's Type", "Segment", "Rejection Cause", "Prioritize", "Follow up date", "Note"];
const ITINERARY_FIELDS = ["Itin: Brief", "Price Brief", "Itin: Status", "Itin: Deadline", "Itin: OP's Link", "Itin: Final Link", "Itin: Proceed by"];
const WINNING_FIELDS = ["Winning Status", "Booking Date", "Booking Ref", "Cost", "P: N/A", "P: 1", "P: 2", "P: 3", "P: 4"];
const FORMULA_FIELDS = ["Project Value (excl VAT)", "VAT", "1% or 3% WHT", "AMT after WHT 3%", "Project Value (excld VAT/WHT)", "Deposit 5% (Incld VAT)", "Profit", "Profit Margin %"];
const FINANCIAL_FIELDS = ["Project Value", ...FORMULA_FIELDS.slice(0, 6), "Cost", "Profit", "Profit Margin %"];
const TABLE_FIELDS = ["Project / Inquiry", "Client", "Segment", "Status", "Revenue", "Travel Date", "Follow up date"];
const DATE_BASES = ["Follow up date", "Travel Date", "Booking Date"];

const clean = (value: unknown) => String(value ?? "").trim();
const numberValue = (value: unknown) => Number(clean(value).replace(/[^0-9.-]/g, "")) || 0;
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "THB", maximumFractionDigits: 0 });
const unique = (values: string[]) => Array.from(new Set(values.map(clean).filter(Boolean))).sort((a, b) => a.localeCompare(b));
const isWinningRecord = (values: Record<string, string>) => clean(values.Status).toLowerCase() === "winning";
const isRejected = (value: string) => clean(value).toLowerCase().includes("reject");
const dateInput = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10); };
const dateValue = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; };

function dateBounds(duration: Duration, selectedYear: string, selectedQuarter: string, customStart: string, customEnd: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const year = today.getFullYear(), month = today.getMonth(), quarter = Math.floor(month / 3);
  const range = (start: Date | null, end: Date | null) => ({ start, end });
  if (duration === "rolling") { const start = new Date(today); start.setDate(start.getDate() - 30); return range(start, null); }
  if (duration === "month") return range(new Date(year, month, 1), new Date(year, month + 1, 0, 23, 59, 59));
  if (duration === "quarter") return range(new Date(year, quarter * 3, 1), new Date(year, quarter * 3 + 3, 0, 23, 59, 59));
  if (duration === "previous-quarter") return range(new Date(year, quarter * 3 - 3, 1), new Date(year, quarter * 3, 0, 23, 59, 59));
  if (duration === "year") return range(new Date(year, 0, 1), new Date(year, 11, 31, 23, 59, 59));
  if (duration === "year-select" && selectedYear) return range(new Date(Number(selectedYear), 0, 1), new Date(Number(selectedYear), 11, 31, 23, 59, 59));
  if (duration === "quarter-select" && selectedQuarter) { const [y, q] = selectedQuarter.split("-").map(Number); return range(new Date(y, (q - 1) * 3, 1), new Date(y, q * 3, 0, 23, 59, 59)); }
  if (duration === "custom") return range(customStart ? new Date(`${customStart}T00:00:00`) : null, customEnd ? new Date(`${customEnd}T23:59:59`) : null);
  return range(null, null);
}

export default function UnifiedSalesPipelinePage({ query = "", canEdit, requester }: { query?: string; canEdit: boolean; requester?: string }) {
  const [mode, setMode] = useState<Mode>("pipeline");
  const [rows, setRows] = useState<SalesPipelineRow[]>([]);
  const [headerRow, setHeaderRow] = useState(13);
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [emails, setEmails] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SalesPipelineRow | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("sheet");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [winningStatuses, setWinningStatuses] = useState<string[]>([]);
  const [owner, setOwner] = useState("");
  const [customerTypes, setCustomerTypes] = useState<string[]>([]);
  const [segments, setSegments] = useState<string[]>([]);
  const [excludeRejected, setExcludeRejected] = useState(false);
  const [duration, setDuration] = useState<Duration>("rolling");
  const [dateBasis, setDateBasis] = useState("Follow up date");
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [selectedQuarter, setSelectedQuarter] = useState(`${new Date().getFullYear()}-${Math.floor(new Date().getMonth() / 3) + 1}`);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/sales-pipeline", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Couldn’t load Pipeline Tour");
      setRows(data.rows || []); setHeaderRow(Number(data.headerRow) || 13); setOptions(data.options || {}); setEmails(data.emails || []);
    } catch (error) {
      toast.error("Couldn’t load Sales Pipeline", { description: error instanceof Error ? error.message : "Please try again." });
    } finally { setLoading(false); }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const modeRows = useMemo(() => rows.filter(item => isWinningRecord(item.values) === (mode === "winning")), [rows, mode]);
  const option = (field: string) => options[field]?.length ? options[field] : unique(rows.map(item => item.values[field]));
  const statusOptions = option("Status").filter(value => value.toLowerCase() !== "winning");
  const winningStatusOptions = option("Winning Status");
  const ownerOptions = option("Project Owner");
  const customerTypeOptions = option("Customer's Type");
  const segmentOptions = option("Segment");
  const years = unique([String(new Date().getFullYear()), ...rows.flatMap(item => DATE_BASES.map(field => dateValue(item.values[field])?.getFullYear().toString() || ""))]).sort((a, b) => Number(b) - Number(a));
  const quarters = years.flatMap(year => [1, 2, 3, 4].map(q => `${year}-${q}`));
  const bounds = dateBounds(duration, selectedYear, selectedQuarter, customStart, customEnd);
  const boundStart = bounds.start?.getTime() ?? null;
  const boundEnd = bounds.end?.getTime() ?? null;

  const visible = useMemo(() => {
    const text = `${query} ${search}`.trim().toLowerCase();
    return modeRows.filter(item => {
      const values = item.values, date = dateValue(values[dateBasis]);
      const timestamp = date?.getTime();
      const withinDate = timestamp !== undefined && (boundStart === null || timestamp >= boundStart) && (boundEnd === null || timestamp <= boundEnd);
      return withinDate && (!statuses.length || statuses.includes(values.Status)) && (!winningStatuses.length || winningStatuses.includes(values["Winning Status"])) && (!owner || values["Project Owner"] === owner) && (!customerTypes.length || customerTypes.includes(values["Customer's Type"])) && (!segments.length || segments.includes(values.Segment)) && !(mode === "pipeline" && excludeRejected && isRejected(values.Status)) && (!text || Object.values(values).join(" ").toLowerCase().includes(text));
    }).sort((a, b) => {
      if (sortBy === "revenue") return numberValue(b.values["Project Value"]) - numberValue(a.values["Project Value"]);
      if (sortBy === "travel") return (dateValue(a.values["Travel Date"])?.getTime() || Infinity) - (dateValue(b.values["Travel Date"])?.getTime() || Infinity);
      if (sortBy === "followup") return (dateValue(a.values["Follow up date"])?.getTime() || Infinity) - (dateValue(b.values["Follow up date"])?.getTime() || Infinity);
      return a.row - b.row;
    });
  }, [modeRows, dateBasis, boundStart, boundEnd, statuses, winningStatuses, owner, customerTypes, segments, excludeRejected, mode, query, search, sortBy]);

  const revenue = visible.reduce((sum, item) => sum + numberValue(item.values["Project Value"]), 0);
  const groupRevenue = (field: "Customer's Type" | "Segment") => unique(visible.map(item => item.values[field])).map(name => { const matching = visible.filter(item => item.values[field] === name); return { name, count: matching.length, value: matching.reduce((sum, item) => sum + numberValue(item.values["Project Value"]), 0) }; }).sort((a, b) => b.value - a.value);
  const byType = groupRevenue("Customer's Type"), bySegment = groupRevenue("Segment");
  const clearFilters = () => { setStatuses([]); setWinningStatuses([]); setOwner(""); setCustomerTypes([]); setSegments([]); setExcludeRejected(false); setDuration("rolling"); setDateBasis(mode === "winning" ? "Booking Date" : "Follow up date"); setCustomStart(""); setCustomEnd(""); };
  const changeMode = (next: Mode) => { setMode(next); setStatuses([]); setWinningStatuses([]); setDateBasis(next === "winning" ? "Booking Date" : "Follow up date"); };
  const open = (item: SalesPipelineRow) => { setCreating(false); setEditing(item); setDraft({ ...item.values }); };
  const add = () => { const row = Math.max(headerRow, ...rows.map(item => item.row)) + 1; const values = { Status: mode === "winning" ? "Winning" : "" }; setCreating(true); setEditing({ row, values: {} }); setDraft(values); };

  async function save() {
    if (!editing || saving) return;
    const fields = [...OVERVIEW_FIELDS, ...ITINERARY_FIELDS, ...(isWinningRecord(draft) ? WINNING_FIELDS : [])].filter(field => field !== "Rejection Cause" || isRejected(draft.Status));
    const changes = Object.fromEntries(fields.filter(field => draft[field] !== editing.values[field]).map(field => [field, draft[field] || ""]));
    if (!Object.keys(changes).length) { setEditing(null); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/sales-pipeline", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ row: editing.row, changes }) });
      const data = await response.json();
      if (!response.ok || !data.item) throw new Error(data.error || "The sheet did not confirm this update");
      setRows(current => current.some(item => item.row === editing.row) ? current.map(item => item.row === editing.row ? data.item : item) : [...current, data.item]);
      setEditing(null); setCreating(false); toast.success(creating ? "Opportunity added" : "Sales record updated", { description: `Pipeline Tour confirmed row ${editing.row}.` });
    } catch (error) { toast.error("Couldn’t save sales change", { description: error instanceof Error ? error.message : "Please try again." }); }
    finally { setSaving(false); }
  }

  const activeFilters = statuses.length + winningStatuses.length + customerTypes.length + segments.length + Number(Boolean(owner)) + Number(excludeRejected) + Number(duration !== "rolling");
  return <section className={`sales-pipeline-page unified-sales-page ${mode === "winning" ? "winning-mode" : "pipeline-mode"}`}>
    <div className="sales-pipeline-head unified-sales-head"><div><span className="eyebrow">Sales 2026 · Pipeline Tour</span><h2>Sales Pipeline</h2><div className="pipeline-mode-switch" aria-label="Pipeline mode"><button className={mode === "pipeline" ? "active" : ""} onClick={() => changeMode("pipeline")}>Pipeline</button><button className={mode === "winning" ? "active" : ""} onClick={() => changeMode("winning")}>Winning</button></div><p>{visible.length} {mode === "winning" ? "winning projects" : "pipeline opportunities"} · {money(revenue)} revenue</p></div><div className="sales-head-buttons"><label className="sales-page-search"><Search/><Input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${mode}`}/></label>{canEdit && <Button onClick={add}><Plus/> Add {mode === "winning" ? "winning project" : "pipeline"}</Button>}<Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Refresh</Button></div></div>

    <section className="panel unified-filter-panel"><div className="sales-filter-head"><div><Filter/><span>Filter {mode}</span></div>{activeFilters > 0 && <button onClick={clearFilters}>Clear filters</button>}</div><div className="unified-filter-grid">
      <div className="filter-stack"><FilterSelect label="Arrange by" value={sortBy} onChange={setSortBy} options={[["sheet", "Sheet order"], ["revenue", "Revenue (highest)"], ["travel", "Travel date"], ["followup", "Follow-up date"]]} icon/><FilterSelect label="Project Owner" value={owner || "all"} onChange={value => setOwner(value === "all" ? "" : value)} options={[["all", "All owners"], ...ownerOptions.map(value => [value, value])]} /></div>
      <div className="filter-stack date-filter-stack"><FilterSelect label="Date basis" value={dateBasis} onChange={setDateBasis} options={DATE_BASES.map(value => [value, value])}/><FilterSelect label="Duration" value={duration} onChange={value => setDuration(value as Duration)} options={[["rolling", "Last 30 days + future"], ["month", "This month"], ["quarter", "This quarter"], ["previous-quarter", "Previous quarter"], ["year", "This year"], ["year-select", "Select year"], ["quarter-select", "Select quarter"], ["custom", "Custom range"]]}/>{duration === "year-select" && <FilterSelect label="Year" value={selectedYear} onChange={setSelectedYear} options={years.map(value => [value, value])}/>} {duration === "quarter-select" && <FilterSelect label="Quarter" value={selectedQuarter} onChange={setSelectedQuarter} options={quarters.map(value => [value, `${value.split("-")[0]} Q${value.split("-")[1]}`])}/>} {duration === "custom" && <div className="custom-date-range"><label><span>Start</span><Input type="date" value={customStart} onChange={event => setCustomStart(event.target.value)}/></label><label><span>End</span><Input type="date" value={customEnd} onChange={event => setCustomEnd(event.target.value)}/></label></div>}</div>
      <ChipFilter label="Customer’s Type" values={customerTypeOptions} selected={customerTypes} onChange={setCustomerTypes}/><ChipFilter label="Segment" values={segmentOptions} selected={segments} onChange={setSegments}/>
      <div className="filter-stack">{mode === "pipeline" ? <><MultiFilter label="Status" values={statusOptions} selected={statuses} onChange={setStatuses}/><button className={`exclude-rejected ${excludeRejected ? "active" : ""}`} onClick={() => setExcludeRejected(value => !value)}>{excludeRejected && <CheckCircle2/>} Exclude Rejected</button></> : <MultiFilter label="Winning Status" values={winningStatusOptions} selected={winningStatuses} onChange={setWinningStatuses}/>}</div>
    </div></section>

    <section className="unified-kpi-grid"><article className="unified-revenue-kpi"><span>{mode === "winning" ? "Winning revenue" : "Pipeline revenue"}</span><strong>{loading ? "…" : money(revenue)}</strong><small>{visible.length} filtered {visible.length === 1 ? "record" : "records"}</small><TrendingUp/></article><RevenueCard title="Revenue by customer type" groups={byType} total={revenue}/><RevenueCard title="Revenue by segment" groups={bySegment} total={revenue}/></section>

    <section className="panel sales-pipeline-table-wrap"><div className="sales-table-title"><div><span className="eyebrow">{mode === "winning" ? "Winning" : "Pipeline"} records</span><h3>{visible.length} results</h3></div><span>Live and editable</span></div>{loading ? <div className="members-loading">Loading Pipeline Tour…</div> : visible.length ? <Table className="sales-pipeline-table unified-sales-table"><TableHeader><TableRow>{TABLE_FIELDS.map(field => <TableHead key={field}>{field === "Project / Inquiry" ? "Project" : field === "Follow up date" ? "Follow-Up Date" : field}</TableHead>)}<TableHead>View/Edit</TableHead></TableRow></TableHeader><TableBody>{visible.map(item => <TableRow key={item.row} onClick={() => open(item)}>{TABLE_FIELDS.map(field => { const displayField = field === "Status" && mode === "winning" ? "Winning Status" : field; const value = field === "Revenue" ? money(numberValue(item.values["Project Value"])) : item.values[displayField] || "—"; return <TableCell key={field}>{field === "Status" ? <span className={`sales-status ${clean(value).toLowerCase().replace(/[^a-z]+/g, "-")}`}>{value}</span> : field === "Revenue" ? <strong className="sales-money">{value}</strong> : value}</TableCell>; })}<TableCell><Button variant="ghost" size="icon" onClick={event => { event.stopPropagation(); open(item); }} aria-label="View or edit opportunity"><Eye/></Button></TableCell></TableRow>)}</TableBody></Table> : <div className="sales-empty-state"><TrendingUp/><strong>No {mode} records match these filters</strong><p>Adjust the duration or filters to see more records.</p></div>}</section>
    <PipelineRecordDialog editing={editing} draft={draft} setDraft={setDraft} options={options} emails={emails} canEdit={canEdit} saving={saving} requester={requester} onClose={() => setEditing(null)} onSave={save}/>
  </section>;
}

function FilterSelect({ label, value, onChange, options, icon = false }: { label: string; value: string; onChange: (value: string) => void; options: string[][]; icon?: boolean }) {
  return <label className="unified-filter-select"><span>{label}</span><Select value={value} onValueChange={onChange}><SelectTrigger>{icon && <ArrowUpDown/>}<SelectValue/></SelectTrigger><SelectContent className="sales-sort-menu">{options.map(([key, text]) => <SelectItem key={key} value={key}>{text}</SelectItem>)}</SelectContent></Select></label>;
}
function ChipFilter({ label, values, selected, onChange }: { label: string; values: string[]; selected: string[]; onChange: (values: string[]) => void }) {
  return <div className="unified-chip-filter"><span>{label}</span><div>{values.map(value => <button key={value} className={selected.includes(value) ? "active" : ""} onClick={() => onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])}>{value}</button>)}</div></div>;
}
function MultiFilter({ label, values, selected, onChange }: { label: string; values: string[]; selected: string[]; onChange: (values: string[]) => void }) {
  return <div className="unified-multi-filter"><span>{label}</span><details className="sales-status-dropdown"><summary>{selected.length ? `${selected.length} selected` : `All ${label.toLowerCase()}`}</summary><div className="sales-status-menu"><div className="sales-status-menu-head"><button onClick={() => onChange(values)}>Select all</button><button onClick={() => onChange([])}>Clear</button></div>{values.map(value => <button key={value} className={selected.includes(value) ? "selected" : ""} onClick={() => onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])}><span>{selected.includes(value) && <CheckCircle2/>}</span>{value}</button>)}</div></details></div>;
}
function RevenueCard({ title, groups, total }: { title: string; groups: Array<{ name: string; count: number; value: number }>; total: number }) {
  const max = Math.max(...groups.map(group => group.value), 1);
  return <article className="panel unified-revenue-card"><header><span className="eyebrow">{title}</span><h3>{groups[0]?.name || "No data"}</h3><small>{groups[0] ? `${money(groups[0].value)} highest revenue` : "Waiting for filtered data"}</small></header><div className="unified-revenue-list">{groups.length ? groups.map(group => <div key={group.name}><div><span>{group.name}</span><strong>{money(group.value)}</strong></div><i><b style={{ width: `${group.value / max * 100}%` }}/></i><small>{total ? (group.value / total * 100).toFixed(1) : "0.0"}% · {group.count} records</small></div>) : <p>No revenue in this group</p>}</div></article>;
}

function PipelineRecordDialog({ editing, draft, setDraft, options, emails, canEdit, saving, requester, onClose, onSave }: { editing: SalesPipelineRow | null; draft: Record<string, string>; setDraft: (next: Record<string, string>) => void; options: Record<string, string[]>; emails: string[]; canEdit: boolean; saving: boolean; requester?: string; onClose: () => void; onSave: () => void }) {
  const [confirmWinning, setConfirmWinning] = useState(false);
  const winning = isWinningRecord(draft);
  const ownerSuggestions = unique([...emails, ...(options["Project Owner"] || [])]);
  const change = (field: string, value: string) => {
    if (field === "Status" && value.toLowerCase() === "winning" && !isWinningRecord(draft)) { setConfirmWinning(true); return; }
    setDraft({ ...draft, [field]: value });
  };
  return <><Dialog open={Boolean(editing)} onOpenChange={open => !open && !saving && onClose()}><DialogContent className={`merged-sales-dialog ${winning ? "winning-record-dialog" : ""}`}><DialogHeader><DialogTitle>{canEdit ? "Edit" : "View"} sales opportunity</DialogTitle><DialogDescription>Changes save to the existing row in Sales 2026 · Pipeline Tour.</DialogDescription></DialogHeader>{winning && <FinancialVisual values={draft}/>}<datalist id="merged-sales-emails">{ownerSuggestions.map(email => <option key={email} value={email}/>)}</datalist><div className="merged-sales-scroll"><FieldSection title="Overview" fields={OVERVIEW_FIELDS.filter(field => field !== "Rejection Cause" || isRejected(draft.Status))} values={draft} options={options} disabled={!canEdit} onChange={change}/><FieldSection title="Itinerary" fields={ITINERARY_FIELDS} values={draft} options={options} disabled={!canEdit} onChange={change}/>{winning && <FieldSection title="Winning" fields={WINNING_FIELDS} values={draft} options={options} disabled={!canEdit} onChange={change} gold/>}{winning && <section className="merged-field-section formula-section"><h3>Calculated financial fields</h3><div>{FORMULA_FIELDS.map(field => <label key={field}><span>{field}</span><Input value={draft[field] || ""} disabled/></label>)}</div></section>}</div><DialogFooter className="pipeline-edit-actions"><Button variant="outline" onClick={onClose} disabled={saving}>Close</Button>{canEdit && <Button onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>}</DialogFooter></DialogContent></Dialog><Dialog open={confirmWinning} onOpenChange={setConfirmWinning}><DialogContent className="winning-confirm-dialog"><DialogHeader><DialogTitle>Change this record to Winning?</DialogTitle><DialogDescription>Winning fields will become available on this same Pipeline Tour row. No row will be moved or deleted.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setConfirmWinning(false)}>Cancel</Button><Button onClick={() => { setDraft({ ...draft, Status: "Winning", "Project Owner": draft["Project Owner"] || requester || "" }); setConfirmWinning(false); }}>Confirm Winning</Button></DialogFooter></DialogContent></Dialog></>;
}
function FieldSection({ title, fields, values, options, disabled, onChange, gold = false }: { title: string; fields: string[]; values: Record<string, string>; options: Record<string, string[]>; disabled: boolean; onChange: (field: string, value: string) => void; gold?: boolean }) {
  return <section className={`merged-field-section ${gold ? "gold" : ""}`}><h3>{title}</h3><div>{fields.map(field => <EditorField key={field} field={field} value={values[field] || ""} options={options[field] || []} disabled={disabled} onChange={value => onChange(field, value)}/>)}</div></section>;
}
function EditorField({ field, value, options, disabled, onChange }: { field: string; value: string; options: string[]; disabled: boolean; onChange: (value: string) => void }) {
  const full = ["Requirement", "AI Summary", "Note", "Prioritize"].includes(field);
  if (field === "Prioritize") return <label className="merged-field-full"><span>Prioritize</span><div className="priority-stars">{[1, 2, 3, 4, 5].map(star => <button type="button" key={star} disabled={disabled} className={star <= Number(value.match(/[1-5]/)?.[0] || 0) ? "active" : ""} onClick={() => onChange(String(star))}>★</button>)}</div></label>;
  const type = field.includes("Date") || field.includes("Deadline") ? "date" : field.includes("Link") || field === "Folder" ? "url" : field === "Project Owner" || field === "Itin: Proceed by" ? "email" : "text";
  const renderedValue = type === "date" ? dateInput(value) : value;
  return <label className={full ? "merged-field-full" : ""}><span>{field}</span>{options.length ? <Select disabled={disabled} value={value} onValueChange={onChange}><SelectTrigger><SelectValue placeholder={`Select ${field}`}/></SelectTrigger><SelectContent className="sales-sort-menu">{options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select> : ["Requirement", "AI Summary", "Note", "Itin: Brief", "Price Brief"].includes(field) ? <Textarea disabled={disabled} value={value} onChange={event => onChange(event.target.value)}/> : <Input disabled={disabled} list={type === "email" ? "merged-sales-emails" : undefined} type={type} value={renderedValue} onChange={event => onChange(event.target.value)}/>}</label>;
}
function FinancialVisual({ values }: { values: Record<string, string> }) {
  const revenue = numberValue(values["Project Value (excld VAT/WHT)"]) || numberValue(values["Project Value"]), cost = numberValue(values.Cost), profit = numberValue(values.Profit) || revenue - cost, margin = numberValue(values["Profit Margin %"]) || (revenue ? profit / revenue * 100 : 0);
  return <section className="merged-financial-visual"><header><div><span>Net project value</span><strong>{money(revenue)}</strong></div><div><span>Cost</span><strong>{money(cost)}</strong></div><div className={profit < 0 ? "negative" : "positive"}><span>Profit</span><strong>{money(profit)}</strong></div><div><span>Margin</span><strong>{margin.toFixed(1)}%</strong></div></header><div className="financial-flow">{FINANCIAL_FIELDS.map(field => <div key={field}><span>{field}</span><strong>{field.includes("Margin") ? `${numberValue(values[field]).toFixed(1)}%` : money(numberValue(values[field]))}</strong></div>)}</div></section>;
}
