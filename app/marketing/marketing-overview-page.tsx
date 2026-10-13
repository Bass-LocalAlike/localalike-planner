"use client";
import { useEffect,useState } from "react";
import { AlertTriangle,BriefcaseBusiness,CalendarDays,ClipboardList,FileText,RefreshCw,Target,Users } from "lucide-react";
import { Button } from "@/components/ui/button";

type Summary={activeProjects:number;content:number;openTasks:number;openIssues:number;exhibitions:number;joinTours:number;leads:number};
const cards=[
 ["activeProjects","Active projects",BriefcaseBusiness,"Projects currently tracked"],
 ["content","Content records",FileText,"Planner production records"],
 ["openTasks","Tasks",ClipboardList,"Tracker assignments"],
 ["openIssues","Operational issues",AlertTriangle,"Operation Log records"],
 ["exhibitions","Exhibitions",CalendarDays,"Event and booth records"],
 ["joinTours","Join tours",Target,"Promotion records"],
 ["leads","Marketing leads",Users,"Lead records"],
] as const;

export default function MarketingOverviewPage({navigate}:{navigate:(page:"Projects & Campaigns"|"Planner"|"Task Management"|"Operation Log"|"Exhibitions & Booths"|"Join Tour"|"Leads")=>void}){
 const [summary,setSummary]=useState<Summary|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){setLoading(true);setError("");try{const response=await fetch("/api/marketing-operations?module=overview",{cache:"no-store"}),result=await response.json() as {error?:string;summary?:Summary};if(!response.ok||!result.summary)throw new Error(result.error||"Couldn’t load overview");setSummary(result.summary)}catch(reason){setError(reason instanceof Error?reason.message:"Marketing overview is unavailable")}finally{setLoading(false)}}
 // The overview is loaded once when this authenticated page mounts.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{void load()},[]);
 const routes={activeProjects:"Projects & Campaigns",content:"Planner",openTasks:"Task Management",openIssues:"Operation Log",exhibitions:"Exhibitions & Booths",joinTours:"Join Tour",leads:"Leads"} as const;
 return <section className="marketing-overview-page"><div className="module-page-head"><div><span className="eyebrow">Marketing Operations</span><h2>Marketing Overview</h2><p>Live operational totals from the connected Google Sheets databases.</p></div><div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className={loading?"spin":""}/>Refresh</Button></div></div>
  {error?<section className="panel module-error"><AlertTriangle/><div><strong>Overview unavailable</strong><p>{error}</p><small>No sample figures are displayed when a source is unavailable.</small></div></section>:<div className="marketing-overview-kpis">{cards.map(([key,label,Icon,detail])=><button key={key} onClick={()=>navigate(routes[key])} disabled={loading}><Icon/><span>{label}</span><strong>{loading?"…":String(summary?.[key]??0)}</strong><small>{detail}</small></button>)}</div>}
  <div className="marketing-overview-layout"><section className="panel"><span className="eyebrow">Workflow</span><h3>Planning → Publishing</h3><p>Open a KPI card to work with its authoritative database. Records remain in their source sheet and are connected through permanent IDs.</p><div className="workflow-line">{["Planning","Assignment","Production","Approval","Publishing","Engagement","Reporting"].map((value,index)=><span key={value}><i>{index+1}</i>{value}</span>)}</div></section><section className="panel"><span className="eyebrow">Data integrity</span><h3>Live source status</h3><ul><li>Google Sheets remains the operational database.</li><li>Formula and permanent-ID fields stay protected.</li><li>Unsupported modules show a connection requirement instead of invented data.</li></ul></section></div>
 </section>;
}
