"use client";

import {WebsiteSource,origin} from "@/app/website/source";
import WebsiteRequests from "./website-requests";
import { useEffect, useMemo, useState, useRef } from "react";
import { ListPager, usePagedList } from "@/components/list-pager";
import { freshRead } from "@/lib/sales-master/fresh-read";
import { AlertTriangle, ArrowLeft, ArrowUpDown, CheckCircle2, ExternalLink, Eye, Filter, MessageCircle, Plus, RefreshCw, Search, TrendingUp, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import {numeric} from '@/lib/sales-master/model';
import {useCoordinatorChat} from '@/app/workforce/coordinator-chat-provider';
import BookingWorkspace from '@/app/sales-master/booking-workspace';
import QualityPanel from '@/app/sales-master/quality-panel';
import {saveBooking} from '@/lib/sales-master/legacy';
export type SalesPipelineRow = { id?:string;version?:string;row: number; values: Record<string, string> };
type Mode = "pipeline" | "winning";
type Duration = "rolling" | "month" | "quarter" | "previous-quarter" | "year" | "year-select" | "quarter-select" | "custom";

const OVERVIEW_FIELDS = ["Project / Inquiry", "Client", "Segment", "Status", "Stage", "Project Owner", "Quoted Value (THB)", "Confidence %", "Expected Close Date", "Travel Date", "Travel End", "Folder", "Rejection Cause", "Closed Date", "Follow up date", "Note"];
const ITINERARY_FIELDS:string[] = [];
const WINNING_FIELDS = ["Booking Date", "Approved Winning Value (THB)", "Confirmation Evidence", "Invoice Requirement", "Payment Terms"];
const PAYMENT_FIELDS:string[] = [];
const FORMULA_FIELDS = ["Project Value (excl VAT)", "VAT", "1% or 3% WHT", "AMT after WHT 3%", "Project Value (excld VAT/WHT)", "Deposit 5% (Incld VAT)", "Profit", "Profit Margin %"];
const FINANCIAL_FIELDS = ["Project Value", ...FORMULA_FIELDS.slice(0, 6), "Cost", "Profit", "Profit Margin %"];
const TABLE_FIELDS = ["Project / Inquiry", "Client", "Segment", "Status", "Revenue", "Travel Date", "Follow up date"];
const DATE_BASES = ["Follow up date", "Travel Date", "Booking Date"];
const FIELD_OPTION_FALLBACKS: Record<string, string[]> = {
  "Itin: Status": ["Requested", "Itin: Ready", "In Progress", "To Edit", "Editing", "Approve", "Done"],
};
const REQUIRED_ITINERARY_FIELDS = ["Itin: Brief", "Project Owner", "Itin: Proceed by", "Itin: Deadline"];
const REQUIRED_WINNING_FIELDS = ["Booking Date", "Approved Winning Value (THB)", "Confirmation Evidence"];
const FIELD_LABELS: Record<string, string> = {
  "No. of Travellers": "Number of Travellers",
  "Itin: Brief": "Brief of Itinerary",
  "Itin: Status": "Itinerary Status",
  "Itin: Deadline": "Deadline of Request",
  "Itin: OP's Link": "Link from Operation Team",
  "Itin: Final Link": "Link for Customer",
  "P: N/A": "One-time Payment",
  "P: 1": "Payment 1",
  "P: 2": "Payment 2",
  "P: 3": "Payment 3",
  "P: 4": "Payment 4",
};

const clean = (value: unknown) => String(value ?? "").trim();
const numberValue = (value: unknown) => Number(clean(value).replace(/[^0-9.-]/g, "")) || 0;
const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "THB", maximumFractionDigits: 0 });
const unique = (values: string[]) => Array.from(new Set(values.map(clean).filter(Boolean))).sort((a, b) => a.localeCompare(b));
const isWinningRecord = (values: Record<string, string>) => /^winning(?::|$)/i.test(clean(values.Status));
const isRejected = (value: string) => clean(value).toLowerCase().includes("reject");
const dateInput = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10); };
const dateValue = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; };
const labelFor = (field: string) => FIELD_LABELS[field] || field;
const validLink = (value: string) => { try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; } catch { return false; } };
const validTravelDate = (value:string) => !value||!Number.isNaN(Date.parse(value));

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
  const chat=useCoordinatorChat();
  const [attention,setAttention]=useState('all'),[showFilters,setShowFilters]=useState(false);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const [mode, setMode] = useState<Mode>("pipeline");
  const [rows, setRows] = useState<SalesPipelineRow[]>([]);
  const [headerRow, setHeaderRow] = useState(13);
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [emails, setEmails] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SalesPipelineRow | null>(null);
  const [workspaceId,setWorkspaceId]=useState<string|null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("sheet");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [loadError,setLoadError]=useState("");
  const [winningStatuses, setWinningStatuses] = useState<string[]>([]);
  const [owner, setOwner] = useState("");
  const [customerTypes, setCustomerTypes] = useState<string[]>([]);
  const [segments, setSegments] = useState<string[]>([]);
  const [excludeRejected, setExcludeRejected] = useState(false);
  const [duration, setDuration] = useState<Duration>("rolling");
  const [dateBasis, setDateBasis] = useState("all");
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [selectedQuarter, setSelectedQuarter] = useState(`${new Date().getFullYear()}-${Math.floor(new Date().getMonth() / 3) + 1}`);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const activeLoad=useRef<AbortController|null>(null);
  async function load() {
    if(activeLoad.current)return;const abort=new AbortController();activeLoad.current=abort;const deadline=setTimeout(()=>abort.abort(),45000);
    setLoading(true);
    try {
      const response = await fetch(freshRead() ? "/api/sales-pipeline?fresh=1" : "/api/sales-pipeline", { cache: "no-store",signal:abort.signal });
      const data = await response.json() as {error?:string;rows?:SalesPipelineRow[];headerRow?:number;options?:Record<string,string[]>;emails?:string[]};
      if (!response.ok) throw new Error(data.error || "Couldn’t load Pipeline Tour");
      setLoadError("");setRows(data.rows || []); setHeaderRow(Number(data.headerRow) || 13); setOptions(data.options || {}); setEmails(data.emails || []);
    } catch (error) {
      if(activeLoad.current===abort)setLoadError(abort.signal.aborted?"The request timed out. Please retry.":error instanceof Error?error.message:"Sales records unavailable");
    } finally { clearTimeout(deadline);if(activeLoad.current===abort){activeLoad.current=null;setLoading(false);} }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {window.clearTimeout(timer);const abort=activeLoad.current;activeLoad.current=null;abort?.abort();};
  }, []);

  const modeRows = useMemo(() => rows.filter(item => isWinningRecord(item.values) === (mode === "winning")), [rows, mode]);
  const option = (field: string) => options[field]?.length ? options[field] : FIELD_OPTION_FALLBACKS[field]?.length ? FIELD_OPTION_FALLBACKS[field] : unique(rows.map(item => item.values[field]));
  const statusOptions = option("Status").filter(value => value.toLowerCase() !== "winning");
  const winningStatusOptions = option("Winning Status");
  const ownerOptions = option("Project Owner");
  const customerTypeOptions = option("Customer's Type");
  const segmentOptions = option("Segment");
  const editorOptions = Object.fromEntries(unique([...OVERVIEW_FIELDS, ...ITINERARY_FIELDS, ...WINNING_FIELDS, ...PAYMENT_FIELDS]).map(field => [field, option(field)]));
  const years = unique([String(new Date().getFullYear()), ...rows.flatMap(item => DATE_BASES.map(field => dateValue(item.values[field])?.getFullYear().toString() || ""))]).sort((a, b) => Number(b) - Number(a));
  const quarters = years.flatMap(year => [1, 2, 3, 4].map(q => `${year}-${q}`));
  const bounds = dateBounds(duration, selectedYear, selectedQuarter, customStart, customEnd);
  const boundStart = bounds.start?.getTime() ?? null;
  const boundEnd = bounds.end?.getTime() ?? null;

  const [source,setSource]=useState("");
  const visible = useMemo(() => {
    const text = `${query} ${search}`.trim().toLowerCase();
    return modeRows.filter(item => {
      const values = item.values, date = dateBasis === "all" ? null : dateValue(values[dateBasis]);
      const timestamp = date?.getTime();
      const withinDate = dateBasis === "all" || (timestamp !== undefined && (boundStart === null || timestamp >= boundStart) && (boundEnd === null || timestamp <= boundEnd));
      const followup=dateInput(values['Follow up date']||''),closed=/^Closed:/i.test(values.Status||'');
      const attentionMatch=attention==='all'||attention==='overdue'&&!closed&&!!followup&&followup<today||attention==='today'&&!closed&&followup===today||attention==='unassigned'&&!values['Project Owner']||attention==='undated'&&!closed&&!followup;
      return (!source || (source==="web"?["inbound","shared"].includes(String(origin(item))):source===origin(item))) && attentionMatch && withinDate && (!statuses.length || statuses.includes(values.Status)) && (!winningStatuses.length || winningStatuses.includes(values["Winning Status"])) && (!owner || values["Project Owner"] === owner) && (!customerTypes.length || customerTypes.includes(values["Customer's Type"])) && (!segments.length || segments.includes(values.Segment)) && !(mode === "pipeline" && excludeRejected && isRejected(values.Status)) && (!text || Object.values(values).join(" ").toLowerCase().includes(text));
    }).sort((a, b) => {
      if (sortBy === "revenue") return numberValue(b.values["Project Value"]) - numberValue(a.values["Project Value"]);
      if (sortBy === "travel") return (dateValue(a.values["Travel Date"])?.getTime() || Infinity) - (dateValue(b.values["Travel Date"])?.getTime() || Infinity);
      if (sortBy === "followup") return (dateValue(a.values["Follow up date"])?.getTime() || Infinity) - (dateValue(b.values["Follow up date"])?.getTime() || Infinity);
      if (sortBy === "priority") return numberValue(b.values.Prioritize) - numberValue(a.values.Prioritize);
      return a.row - b.row;
    });
  }, [source, modeRows, dateBasis, boundStart, boundEnd, statuses, winningStatuses, owner, customerTypes, segments, excludeRejected, mode, query, search, sortBy, attention, today]);
  const pager = usePagedList(visible, visible);

  const missingValues=visible.filter(item=>numeric(item.values['Project Value'])===null).length;
  const deepLinkUsed=useRef(false);
  useEffect(()=>{if(deepLinkUsed.current||!rows.length)return;const id=new URLSearchParams(window.location.search).get('booking');if(id&&rows.some(row=>row.id===id)){deepLinkUsed.current=true;queueMicrotask(()=>setWorkspaceId(id));}},[rows]);
  const revenue = visible.reduce((sum, item) => sum + (numeric(item.values["Project Value"])??0), 0);
  const revenueLabel=visible.length&&missingValues===visible.length?'Not recorded':money(revenue);
  const groupRevenue = (field: "Customer's Type" | "Segment") => unique(visible.filter(item=>numeric(item.values["Project Value"])!==null).map(item => item.values[field])).map(name => { const matching = visible.filter(item => item.values[field] === name&&numeric(item.values["Project Value"])!==null); return { name, count: matching.length, value: matching.reduce((sum, item) => sum + numberValue(item.values["Project Value"]), 0) }; }).sort((a, b) => b.value - a.value);
  const byType = groupRevenue("Customer's Type"), bySegment = groupRevenue("Segment");
  const clearFilters = () => { setAttention('all'); setStatuses([]); setWinningStatuses([]); setOwner(""); setCustomerTypes([]); setSegments([]); setExcludeRejected(false); setDuration("rolling"); setDateBasis("all"); setCustomStart(""); setCustomEnd(""); };
  const changeMode = (next: Mode) => { setMode(next); setStatuses([]); setWinningStatuses([]); };
  const open = (item: SalesPipelineRow) => { setCreating(false); setEditing(item); setDraft({ ...item.values }); };
  const add = () => { const row = Math.max(headerRow, ...rows.map(item => item.row)) + 1; const values = { Status: mode === "winning" ? "Winning: Confirmed" : "Pipeline: New" }; setCreating(true); setEditing({ row, values: {} }); setDraft(values); };

  async function save() {
    if (!editing || saving) return;
    if (!validTravelDate(draft["Travel Date"] || "")) { toast.error("Travel Date requires a specific date", { description: "Use a format such as 12 Jan 2027 or 12–18 Jan 2027." }); return; }
    const fields = [...OVERVIEW_FIELDS.filter(field => field !== "Project Value"), ...ITINERARY_FIELDS, ...PAYMENT_FIELDS, ...WINNING_FIELDS].filter(field => field !== "Rejection Cause" || isRejected(draft.Status));
    const changes = Object.fromEntries(fields.filter(field => draft[field] !== editing.values[field]).map(field => [field, draft[field] || ""]));
    if (!Object.keys(changes).length) { setEditing(null); return; }
    setSaving(true);
    try {
      const data = await saveBooking(editing, changes);
      setRows(current => current.some(item => item.row === editing.row) ? current.map(item => item.row === editing.row ? {...item,...data.item} : item) : [...current, data.item]);
      setEditing(null); if(creating&&data.item?.id)setWorkspaceId(data.item.id); setCreating(false); toast.success(creating ? "Opportunity added" : "Sales record updated", { description: `Booking ID ${data.item?.id} confirmed.` });
    } catch (error) { toast.error("Couldn’t save sales change", { description: error instanceof Error ? error.message : "Please try again." }); }
    finally { setSaving(false); }
  }

  const updateOpenRecord = (item: SalesPipelineRow) => {
    setRows(current => current.some(row => row.row === item.row) ? current.map(row => row.row === item.row ? {...row,...item} : row) : [...current, item]);
    setEditing(item);
    setDraft({ ...item.values });
    setCreating(false);
  };

  const activeFilters = statuses.length + winningStatuses.length + customerTypes.length + segments.length + Number(Boolean(owner)) + Number(excludeRejected) + Number(dateBasis !== "all") + Number(dateBasis !== "all" && duration !== "rolling");
  return <section className={`sales-pipeline-page unified-sales-page ${mode === "winning" ? "winning-mode" : "pipeline-mode"}`}>
    {loadError&&<p role="alert" className="master-error">{loadError}<Button onClick={()=>void load()}>Retry</Button></p>}<div className="sales-pipeline-head unified-sales-head"><div><div className="pipeline-mode-switch" aria-label="Pipeline mode"><button className={mode === "pipeline" ? "active" : ""} onClick={() => changeMode("pipeline")}>Pipeline</button><button className={mode === "winning" ? "active" : ""} onClick={() => changeMode("winning")}>Winning</button></div><p>{loading&&!rows.length?"Loading records…":loadError&&!rows.length?"Records unavailable":`${visible.length} ${mode==="winning"?"winning bookings":"pipeline opportunities"} · ${revenueLabel}`}</p></div><div className="sales-head-buttons"><label className="sales-page-search"><Search/><Input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${mode}`}/></label><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "spin" : ""}/> Refresh</Button>{canEdit && <Button onClick={add}><Plus/> Add {mode === "winning" ? "winning project" : "pipeline"}</Button>}</div></div>

    {mode==='pipeline'&&<WebsiteRequests refresh={()=>void load()}/>}
    <div className="sales-attention-bar"><div className="sales-attention-strip" role="group" aria-label="Sales follow-up filters">{[['all','All opportunities'],['overdue','Overdue follow-ups'],['today','Due today'],['undated','No follow-up date'],['unassigned','Unassigned']].map(([key,label])=><button key={key} aria-pressed={attention===key} onClick={()=>setAttention(key)}>{label}</button>)}</div><div className="sales-attention-actions"><button aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><Filter size={14}/>Filters{activeFilters?' · '+activeFilters:''}</button><button onClick={()=>chat.openChat('coordinator','Review the current sales pipeline. Focus on overdue follow-ups, unassigned opportunities and missing values. Use the saved sales source; do not contact clients or change prices without my direction.')}><MessageCircle size={14}/>Ask Ari</button></div></div>
    <section hidden={!showFilters} className="panel unified-filter-panel"><div className="sales-filter-head"><div><Filter/><span>Filter {mode}</span></div>{activeFilters > 0 && <button onClick={clearFilters}>Clear filters</button>}</div><div className="unified-filter-grid">
      <div className="filter-stack"><FilterSelect label="Arrange by" value={sortBy} onChange={setSortBy} options={[["sheet", "Sheet order"], ["priority", "Priority (highest)"], ["revenue", "Revenue (highest)"], ["travel", "Travel date"], ["followup", "Follow-up date"]]} icon/><FilterSelect label="Project Owner" value={owner || "all"} onChange={value => setOwner(value === "all" ? "" : value)} options={[["all", "All owners"], ...ownerOptions.map(value => [value, value])]} /></div>
      <div className="filter-stack date-filter-stack"><FilterSelect label="Date basis" value={dateBasis} onChange={setDateBasis} options={[["all", "All dates"], ...DATE_BASES.map(value => [value, value])]}/>{dateBasis !== "all" && <><FilterSelect label="Duration" value={duration} onChange={value => setDuration(value as Duration)} options={[["rolling", "Last 30 days + future"], ["month", "This month"], ["quarter", "This quarter"], ["previous-quarter", "Previous quarter"], ["year", "This year"], ["year-select", "Select year"], ["quarter-select", "Select quarter"], ["custom", "Custom range"]]}/>{duration === "year-select" && <FilterSelect label="Year" value={selectedYear} onChange={setSelectedYear} options={years.map(value => [value, value])}/>} {duration === "quarter-select" && <FilterSelect label="Quarter" value={selectedQuarter} onChange={setSelectedQuarter} options={quarters.map(value => [value, `${value.split("-")[0]} Q${value.split("-")[1]}`])}/>} {duration === "custom" && <div className="custom-date-range"><label><span>Start</span><Input type="date" value={customStart} onChange={event => setCustomStart(event.target.value)}/></label><label><span>End</span><Input type="date" value={customEnd} onChange={event => setCustomEnd(event.target.value)}/></label></div>}</>}</div>
      {customerTypeOptions.length>0&&<ChipFilter label="Customer’s Type" values={customerTypeOptions} selected={customerTypes} onChange={setCustomerTypes}/>}<ChipFilter label="Segment" values={segmentOptions} selected={segments} onChange={setSegments}/>
      <div className="filter-stack">{mode === "pipeline" ? <><MultiFilter label="Status" values={statusOptions} selected={statuses} onChange={setStatuses}/><button className={`exclude-rejected ${excludeRejected ? "active" : ""}`} onClick={() => setExcludeRejected(value => !value)}>{excludeRejected && <CheckCircle2/>} Exclude Rejected</button></> : <MultiFilter label="Winning Status" values={winningStatusOptions} selected={winningStatuses} onChange={setWinningStatuses}/>}</div>
    </div></section>

    <section className="unified-kpi-grid"><article className="unified-revenue-kpi"><span>{mode === "winning" ? "Winning revenue" : "Pipeline revenue"}</span><strong>{loading && !rows.length ? "…" : revenueLabel}</strong><small>{visible.length} filtered {visible.length === 1 ? "record" : "records"}{missingValues?' · '+missingValues+' values not recorded; excluded from total':''}</small><TrendingUp/></article><RevenueCard title="Revenue by customer type" groups={byType} total={revenue}/><RevenueCard title="Revenue by segment" groups={bySegment} total={revenue}/></section>

    {!(loading&&!rows.length)&&!loadError&&<QualityPanel tables={{'SALES PIPELINE':{sheet:'SALES PIPELINE',headers:[],rows:rows.filter(r=>!!r.id).map(r=>({...r,id:r.id!,version:r.version||''}))}}} onOpen={setWorkspaceId}/>}
    <section className="panel sales-pipeline-table-wrap"><div className="sales-table-title"><h3>{mode === "winning" ? "Winning" : "Pipeline"} records<span>{visible.length} {visible.length === 1 ? "result" : "results"}</span></h3><select aria-label="Website source" value={source} onChange={e=>setSource(e.target.value)}><option value="">All sources</option><option value="web">From website</option><option value="shared">Proposal shared</option><option value="inbound">No shared proposal · Website</option><option value="unlinked">No website link</option><option value="unknown">Status unavailable</option></select><span>{canEdit?'Open a record to update follow-up and ownership':'Read only'}</span></div>{loading && !rows.length ? <div className="members-loading">Loading Pipeline Tour…</div> : visible.length ? <><div className="pipeline-mobile-list page-fade" key={pager.page} data-busy={pager.busy || undefined}>{pager.visible.map(item => { const status = item.values[mode === "winning" ? "Winning Status" : "Status"] || "—"; const segment = item.values.Segment || "—"; return <button type="button" key={item.row} className="pipeline-mobile-record" onClick={() => open(item)}><span className={`pipeline-mobile-dot status-${clean(status).toLowerCase().replace(/[^a-z]+/g, "-")}`} title={status}/><span className="pipeline-mobile-copy"><WebsiteSource row={item}/><strong>{item.values["Project / Inquiry"] || "Untitled project"}</strong><small>{item.values.Client || "No client"}</small></span><span className="pipeline-mobile-segment"><i/><small>{segment}</small></span><strong className="pipeline-mobile-revenue">{(numeric(item.values["Project Value"])!==null?money(numeric(item.values["Project Value"])!):"Not recorded")}</strong><span className="pipeline-mobile-edit" aria-hidden="true"><Eye/></span></button>; })}</div><Table className="sales-pipeline-table unified-sales-table"><TableHeader><TableRow>{TABLE_FIELDS.map(field => <TableHead key={field}>{field === "Project / Inquiry" ? "Project" : field === "Follow up date" ? "Follow-Up Date" : field}</TableHead>)}<TableHead><span className="sr-only">View or edit</span></TableHead></TableRow></TableHeader><TableBody key={pager.page} className="page-fade" data-busy={pager.busy || undefined}>{pager.visible.map(item => <TableRow key={item.row} onClick={() => open(item)}>{TABLE_FIELDS.map(field => { const displayField = field === "Status" && mode === "winning" ? "Winning Status" : field; const value = field === "Revenue" ? (numeric(item.values["Project Value"])!==null?money(numeric(item.values["Project Value"])!):"Not recorded") : item.values[displayField] || "—"; return <TableCell key={field}>{field==="Project / Inquiry" ? <span className="sales-project-cell"><strong title={value}>{value}</strong><WebsiteSource row={item}/></span> : field === "Status" ? <span className={`sales-status ${clean(value).toLowerCase().replace(/[^a-z]+/g, "-")}`} title={value}>{value.replace(/^(Pipeline|Winning):\s*/i,"")}</span> : field === "Revenue" ? <strong className="sales-money">{value}</strong> : value}</TableCell>; })}<TableCell><Button variant="ghost" size="icon" onClick={event => { event.stopPropagation(); open(item); }} aria-label="View or edit opportunity"><Eye/></Button></TableCell></TableRow>)}</TableBody></Table><ListPager pager={pager} label="records" onChange={() => document.querySelector(".sales-pipeline-table-wrap")?.scrollIntoView({ block: "start", behavior: "auto" })}/></> : <div className="sales-empty-state"><TrendingUp/><strong>No {mode} records match these filters</strong><p>Adjust the duration or filters to see more records.</p></div>}</section>
    {workspaceId&&<BookingWorkspace key={workspaceId} id={workspaceId} onClose={()=>setWorkspaceId(null)}/>}
    <PipelineRecordDialog onWorkspace={setWorkspaceId} editing={editing} draft={draft} setDraft={setDraft} options={editorOptions} emails={emails} canEdit={canEdit} saving={saving} requester={requester} onClose={() => setEditing(null)} onSave={save} onRecordUpdated={updateOpenRecord}/>
  </section>;
}

function FilterSelect({ label, value, onChange, options, icon = false }: { label: string; value: string; onChange: (value: string) => void; options: string[][]; icon?: boolean }) {
  return <label className="unified-filter-select"><span>{label}</span><Select value={value} onValueChange={onChange}><SelectTrigger>{icon && <ArrowUpDown/>}<SelectValue/></SelectTrigger><SelectContent className="sales-sort-menu">{options.map(([key, text]) => <SelectItem key={key} value={key}>{text}</SelectItem>)}</SelectContent></Select></label>;
}
function ChipFilter({ label, values, selected, onChange }: { label: string; values: string[]; selected: string[]; onChange: (values: string[]) => void }) {
  return <div className="unified-chip-filter"><span>{label}</span><div>{values.map(value => <button key={value} className={selected.includes(value) ? "active" : ""} onClick={() => onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])}>{value}</button>)}</div></div>;
}
function MultiFilter({ label, values, selected, onChange }: { label: string; values: string[]; selected: string[]; onChange: (values: string[]) => void }) {
  return <div className="unified-multi-filter"><span>{label}</span><details className="sales-status-dropdown"><summary className="site-native-chevron">{selected.length ? `${selected.length} selected` : `All ${label.toLowerCase()}`}</summary><div className="sales-status-menu"><div className="sales-status-menu-head"><button onClick={() => onChange(values)}>Select all</button><button onClick={() => onChange([])}>Clear</button></div>{values.map(value => <button key={value} className={selected.includes(value) ? "selected" : ""} onClick={() => onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])}><span>{selected.includes(value) && <CheckCircle2/>}</span>{value}</button>)}</div></details></div>;
}
function RevenueCard({ title, groups, total }: { title: string; groups: Array<{ name: string; count: number; value: number }>; total: number }) {
  const max = Math.max(...groups.map(group => group.value), 1);
  return <article className="panel unified-revenue-card"><header><span className="eyebrow">{title}</span><h3>{groups[0]?.name || "No data"}</h3><small>{groups[0] ? `${money(groups[0].value)} highest revenue` : "Waiting for filtered data"}</small></header><div className="unified-revenue-list">{groups.length ? groups.map(group => <div key={group.name}><div><span>{group.name}</span><strong>{money(group.value)}</strong></div><i><b style={{ width: `${group.value / max * 100}%` }}/></i><small>{total ? (group.value / total * 100).toFixed(1) : "0.0"}% · {group.count} records</small></div>) : <p>No revenue in this group</p>}</div></article>;
}

function PipelineRecordDialog({ onWorkspace, editing, draft, setDraft, options, emails, canEdit, saving, requester, onClose, onSave, onRecordUpdated }: { onWorkspace:(id:string)=>void; editing: SalesPipelineRow | null; draft: Record<string, string>; setDraft: (next: Record<string, string>) => void; options: Record<string, string[]>; emails: string[]; canEdit: boolean; saving: boolean; requester?: string; onClose: () => void; onSave: () => void; onRecordUpdated: (item: SalesPipelineRow) => void }) {
  const [confirmWinning, setConfirmWinning] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [paymentChoice, setPaymentChoice] = useState<{ row: number; mode: "one-time" | "installment" } | null>(null);
  const winning = isWinningRecord(draft);
  const ownerSuggestions = unique([...emails, ...(options["Project Owner"] || [])]);
  const allEditableFields = [...OVERVIEW_FIELDS.filter(field => field !== "Project Value"), ...ITINERARY_FIELDS, ...WINNING_FIELDS, ...PAYMENT_FIELDS];
  const dirty = Boolean(editing && allEditableFields.some(field => clean(draft[field]) !== clean(editing.values[field])));
  const itineraryMissing = REQUIRED_ITINERARY_FIELDS.filter(field => !clean(draft[field]));
  const winningMissing = REQUIRED_WINNING_FIELDS.filter(field => !clean(draft[field]));
  const itineraryDone = clean(draft["Itin: Status"]).toLowerCase() === "done";
  const requestStatus = (options["Itin: Status"] || []).find(value => /^request(?:ed)?$/i.test(clean(value)));
  const defaultPaymentMode = ["P: 1", "P: 2", "P: 3", "P: 4"].some(field => clean(draft[field])) ? "installment" : "one-time";
  const paymentMode = paymentChoice && paymentChoice.row === editing?.row ? paymentChoice.mode : defaultPaymentMode;
  const change = (field: string, value: string) => {
    if (field === "Status" && value.toLowerCase() === "winning" && !winning) { setConfirmWinning(true); return; }
    setDraft({ ...draft, [field]: value });
  };
  const tryClose = () => { if (dirty) setConfirmClose(true); else onClose(); };

  async function patchRecord(changes: Record<string, string>, action: "request" | "winning") {
    if (!editing) return;
    const data = await saveBooking(editing, changes);
    onRecordUpdated(data.item);
    toast.success(action === "request" ? "Itinerary requested" : "Moved to Winning", { description: `Booking ID ${data.item?.id} confirmed.` });
  }

  async function requestItinerary() {
    if (!editing || requesting || itineraryMissing.length) return;
    if (!requestStatus && !clean(draft["Itin: Status"])) { toast.error("The sheet dropdown has no Request status", { description: "Add Request or Requested to the Itinerary Status validation list first." }); return; }
    if (!["Project Owner", "Itin: Proceed by"].every(field => /^\S+@\S+\.\S+$/.test(clean(draft[field])))) { toast.error("Project Owner and Itin: Proceed by require valid email addresses"); return; }
    setRequesting(true);
    try {
      const status = clean(draft["Itin: Status"]) || requestStatus || "";
      const changes = Object.fromEntries([...ITINERARY_FIELDS, "Project Owner"].map(field => [field, field === "Itin: Status" ? status : draft[field] || ""]));
      await patchRecord(changes, "request");
    } catch (error) { toast.error("Couldn’t request the itinerary", { description: error instanceof Error ? error.message : "Please try again." }); }
    finally { setRequesting(false); }
  }

  async function moveToWinning() {
    if (!editing || moving || winningMissing.length) return;
    setMoving(true);
    try {
      const changes = Object.fromEntries(allEditableFields.filter(field => clean(draft[field]) !== clean(editing.values[field])).map(field => [field, draft[field] || ""]));
      changes.Status = "Winning: Confirmed";
      if (!changes["Project Owner"] && !clean(draft["Project Owner"]) && requester) changes["Project Owner"] = requester;
      await patchRecord(changes, "winning");
      setConfirmWinning(false);
    } catch (error) { toast.error("Couldn’t move to Winning", { description: error instanceof Error ? error.message : "Please try again." }); }
    finally { setMoving(false); }
  }

  return <>
    <Dialog open={Boolean(editing)} onOpenChange={open => !open && !saving && tryClose()}>
      <DialogContent showCloseButton={false} showExpandButton={false} className={`merged-sales-dialog record-page ${winning ? "winning-record-dialog" : ""}`}>
        <DialogHeader><Button variant="outline" size="sm" className="record-page-back" onClick={tryClose} disabled={saving || requesting || moving}><ArrowLeft/> {winning ? "Winning" : "Pipeline"}</Button><DialogTitle>{draft["Project / Inquiry"] || draft.Project || (canEdit ? "Edit sales opportunity" : "Sales opportunity")}</DialogTitle><DialogDescription>Changes save to the existing row in Sales → Itinerary → Tour delivery.</DialogDescription></DialogHeader>
        <datalist id="merged-sales-emails">{ownerSuggestions.map(email => <option key={email} value={email}/>)}</datalist>
        <div className="merged-sales-scroll">
          <FieldSection title="Overview" fields={OVERVIEW_FIELDS.filter(field => field !== "Rejection Cause" || isRejected(draft.Status))} values={draft} options={options} disabled={!canEdit} onChange={change}/>
          <section className="merged-field-section"><h3>Itinerary assignment</h3><p>Sales assigns and reviews; Operations produces the itinerary.</p><a href={"/itinerary?booking="+encodeURIComponent(editing?.id||"")}>Open itinerary requests →</a></section>
          {<FieldSection title="Confirmation" fields={WINNING_FIELDS} values={draft} options={options} disabled={!canEdit} onChange={change} gold/>}

          {false && <section className="merged-field-section formula-section"><h3>Calculated financial fields</h3><div>{FORMULA_FIELDS.map(field => <label key={field}><span>{field}</span><Input value={draft[field] || ""} disabled/></label>)}</div></section>}
        </div>
        <DialogFooter className="pipeline-edit-actions">{editing?.id&&<Button variant="outline" onClick={()=>onWorkspace(editing.id!)}>Open booking workspace</Button>}<Button variant="outline" onClick={tryClose} disabled={saving || requesting || moving}>Close</Button>{canEdit && <Button onClick={onSave} disabled={saving || requesting || moving}>{saving ? "Saving…" : "Save"}</Button>}{canEdit && !winning && <Button variant="outline" onClick={() => setConfirmWinning(true)} disabled={Boolean(winningMissing.length) || saving || requesting || moving}><Trophy/> Move to Winning</Button>}</DialogFooter>
        {!winning && winningMissing.length > 0 && <p className="action-missing-note">Confirmation requires: {winningMissing.map(labelFor).join(", ")}.</p>}
      </DialogContent>
    </Dialog>
    <Dialog open={confirmWinning} onOpenChange={setConfirmWinning}><DialogContent className="winning-confirm-dialog"><DialogHeader><DialogTitle>Change this record to Winning?</DialogTitle><DialogDescription>The booking keeps its history, customer, itinerary and tour links.</DialogDescription></DialogHeader>{winningMissing.length > 0 && <p className="dialog-validation-error"><AlertTriangle/> Complete: {winningMissing.map(labelFor).join(", ")}.</p>}<DialogFooter><Button variant="outline" onClick={() => setConfirmWinning(false)}>Cancel</Button><Button onClick={moveToWinning} disabled={moving || Boolean(winningMissing.length)}>{moving ? "Saving…" : "Confirm Winning"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={confirmClose} onOpenChange={setConfirmClose}><DialogContent className="winning-confirm-dialog"><DialogHeader><DialogTitle>Discard unsaved changes?</DialogTitle><DialogDescription>Your edits have not been saved to Pipeline Tour.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setConfirmClose(false)}>Keep editing</Button><Button onClick={() => { setConfirmClose(false); onClose(); }}>Discard changes</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
function FieldSection({ title, fields, values, options, disabled, onChange, gold = false }: { title: string; fields: string[]; values: Record<string, string>; options: Record<string, string[]>; disabled: boolean; onChange: (field: string, value: string) => void; gold?: boolean }) {
  return <section className={`merged-field-section ${gold ? "gold" : ""}`}><h3>{title}</h3><div>{fields.map(field => <EditorField key={field} field={field} value={values[field] || ""} options={options[field] || []} disabled={disabled || field === "AI Summary" || field === "Project Value"} onChange={value => onChange(field, value)}/>)}</div></section>;
}
function ItinerarySection({ values, options, disabled, missing, done, requesting, onChange, onRequest }: { values: Record<string, string>; options: Record<string, string[]>; disabled: boolean; missing: string[]; done: boolean; requesting: boolean; onChange: (field: string, value: string) => void; onRequest: () => void }) {
  const complete = REQUIRED_ITINERARY_FIELDS.length - missing.length;
  return <section className="merged-field-section itinerary-request-section"><header><div><h3>Itinerary</h3><p>Complete the itinerary information, then click Request Itinerary.</p></div><span className={missing.length ? "incomplete" : "complete"}>{complete}/{REQUIRED_ITINERARY_FIELDS.length} required fields</span></header><div className="itinerary-progress"><i style={{ width: `${complete / REQUIRED_ITINERARY_FIELDS.length * 100}%` }}/></div>{missing.length > 0 && <p className="itinerary-missing">Missing: {missing.map(labelFor).join(", ")}.</p>}<div>{ITINERARY_FIELDS.map(field => <EditorField key={field} field={field} value={values[field] || ""} options={options[field] || []} disabled={disabled} onChange={value => onChange(field, value)} overdue={field === "Itin: Deadline" && !done}/>)}</div>{!disabled && <Button className="request-itinerary-button" variant="outline" onClick={onRequest} disabled={requesting || Boolean(missing.length)}>{requesting ? "Requesting…" : "Request Itinerary"}</Button>}</section>;
}
function PaymentSection({ values, disabled, mode, onModeChange, onChange }: { values: Record<string, string>; disabled: boolean; mode: "one-time" | "installment"; onModeChange: (mode: "one-time" | "installment") => void; onChange: (field: string, value: string) => void }) {
  const fields = mode === "one-time" ? ["P: N/A"] : ["P: 1", "P: 2", "P: 3", "P: 4"];
  return <section className="merged-field-section gold payment-section"><header><div><h3>Payment</h3><p>Project Value is calculated automatically from these payment amounts.</p></div><div className="payment-mode-switch"><button type="button" className={mode === "one-time" ? "active" : ""} onClick={() => onModeChange("one-time")}>One-time Payment</button><button type="button" className={mode === "installment" ? "active" : ""} onClick={() => onModeChange("installment")}>Installment Payment</button></div></header><div>{fields.map(field => <EditorField key={field} field={field} displayLabel={field === "P: N/A" ? "Project value" : undefined} value={values[field] || ""} options={[]} disabled={disabled} onChange={value => onChange(field, value)}/>)}</div></section>;
}
/** Names are capped where they are typed, so lists can show them in full without an ellipsis. */
const NAME_FIELDS = ["Project / Inquiry", "Project", "Client"], NAME_LIMIT = 80;
function EditorField({ field, value, options, disabled, onChange, overdue = false, displayLabel }: { field: string; value: string; options: string[]; disabled: boolean; onChange: (value: string) => void; overdue?: boolean; displayLabel?: string }) {
  const full = ["Requirement", "AI Summary", "Note", "Prioritize"].includes(field);
  if (field === "Prioritize") return <label className="merged-field-full"><span>Prioritize</span><div className="priority-stars">{[1, 2, 3, 4, 5].map(star => <button type="button" key={star} disabled={disabled} className={star <= Number(value.match(/[1-5]/)?.[0] || 0) ? "active" : ""} onClick={() => onChange(String(star))}>★</button>)}</div></label>;
  const dropdown = ["Customer's Type", "Segment", "Status", "Itin: Status", "Winning Status"].includes(field);
  const type = field === "Travel Date" ? "text" : field.includes("Date") || field.includes("Deadline") ? "date" : field.includes("Link") || field === "Folder" ? "url" : field === "Project Owner" || field === "Itin: Proceed by" ? "email" : "text";
  const renderedValue = type === "date" ? dateInput(value) : value;
  const travelError = field === "Travel Date" && Boolean(value) && !validTravelDate(value);
  const overdueNow = overdue && value && dateValue(value) && dateValue(value)!.getTime() < new Date().setHours(0, 0, 0, 0);
  return <label className={full ? "merged-field-full" : ""}><span>{displayLabel || labelFor(field)}{(field === "AI Summary" || field === "Project Value") && <small>Read-only</small>}{overdueNow && <b className="overdue-label">Overdue</b>}</span>{dropdown ? <><Select disabled={disabled || options.length === 0} value={value} onValueChange={onChange}><SelectTrigger><SelectValue placeholder={options.length ? `Select ${labelFor(field)}` : "No options available"}/></SelectTrigger><SelectContent className="sales-sort-menu">{options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select>{options.length === 0 && <small className="field-error">This dropdown list is not available yet.</small>}</> : ["Requirement", "AI Summary", "Note", "Itin: Brief", "Price Brief"].includes(field) ? <Textarea disabled={disabled} value={value} onChange={event => onChange(event.target.value)}/> : <div className="field-input-with-action"><Input disabled={disabled} maxLength={NAME_FIELDS.includes(field) ? NAME_LIMIT : undefined} list={type === "email" ? "merged-sales-emails" : undefined} type={type} value={renderedValue} placeholder={field === "Travel Date" ? "e.g. 12 Jan 2027 or 12–18 Jan 2027" : undefined} aria-invalid={travelError} onChange={event => onChange(event.target.value)}/>{NAME_FIELDS.includes(field) && !disabled && <small className="field-count">{value.length}/{NAME_LIMIT} characters</small>}{validLink(value) && (field.includes("Link") || field === "Folder") && <a href={value} target="_blank" rel="noreferrer" aria-label={`Open ${labelFor(field)}`}><ExternalLink/></a>}</div>}{field === "Project Value" && <small className="field-guide">Calculated automatically. Add or update the amount in the Payment section.</small>}{field === "Travel Date" && <small className={travelError ? "field-error" : "field-guide"}>{travelError ? "Use a specific date with Jan, Feb, Mar… Generic durations are not accepted." : "Use a specific date or range. Month format: Jan, Feb, Mar…"}</small>}</label>;
}
function FinancialVisual({ values }: { values: Record<string, string> }) {
  const revenue = numberValue(values["Project Value (excld VAT/WHT)"]) || numberValue(values["Project Value"]), cost = numberValue(values.Cost), profit = numberValue(values.Profit) || revenue - cost, margin = numberValue(values["Profit Margin %"]) || (revenue ? profit / revenue * 100 : 0);
  return <section className="merged-financial-visual"><header><div><span>Net project value</span><strong>{money(revenue)}</strong></div><div><span>Cost</span><strong>{money(cost)}</strong></div><div className={profit < 0 ? "negative" : "positive"}><span>Profit</span><strong>{money(profit)}</strong></div><div><span>Margin</span><strong>{margin.toFixed(1)}%</strong></div></header><div className="financial-flow">{FINANCIAL_FIELDS.map(field => <div key={field}><span>{field}</span><strong>{field.includes("Margin") ? `${numberValue(values[field]).toFixed(1)}%` : money(numberValue(values[field]))}</strong></div>)}</div></section>;
}
