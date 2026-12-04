import {decode,encode,formatDate} from './book.mjs';
import {teamMetrics,incidentDelay} from '../../scripts/tracker-migration/calculation-parity.mjs';
const text=v=>String(decode(v)??'');
const day=v=>{v=decode(v);return v instanceof Date?formatDate(v):/^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10):'';};
export function calculateMarketing(book,now,calculateKpis){
 const state=book.state,today=formatDate(now),serial=v=>{const d=day(v);return d?(Date.parse(d+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000:null;};
 const rows=n=>state[n]?.rows||[],get=(n,r,h)=>r[state[n]?.headers.indexOf(h)]??'',set=(n,r,h,v)=>{const t=state[n],c=t?.headers.indexOf(h);if(c<0||c===undefined)return;const i=t.rows.indexOf(r),key=(i+2)+':'+(c+1);if(JSON.stringify(r[c])!==JSON.stringify(encode(v))||/^#(?:REF!|ERROR!|N\/A|VALUE!)/.test(t.display[key]||'')){r[c]=encode(v);delete t.display[key];}};
 const projects=rows('Project'),team=rows('Team Directory');
 // Array spill outputs are derived relations now; occupied cells cannot block them.
 const activeNames=team.filter(r=>text(get('Team Directory',r,'Status')).toLowerCase()==='active').map(r=>text(get('Team Directory',r,'Active Members'))).filter(Boolean).sort((a,b)=>a.localeCompare(b));
 team.forEach((r,i)=>set('Team Directory',r,'Display Name',activeNames[i]||''));
 const activeProjects=projects.filter(r=>['Idea','Planning','Active','Paused'].includes(text(get('Project',r,'Status')))).map(r=>get('Project',r,'Project Name')).filter(Boolean);
 projects.forEach((r,i)=>set('Project',r,'[Help] Active Project',activeProjects[i]||''));
 for(const r of rows('Planner')){const name=text(get('Planner',r,'Project')),p=projects.find(p=>text(get('Project',p,'Project Name')).toLowerCase()===name.toLowerCase());set('Planner',r,'Preference ID',name&&p?get('Project',p,'Project ID'):'');}
 // Tracker outputs were protected stored values in the legacy workbook. Refresh
 // only records with an ID; keep partial rows intact in the immutable archive.
 for(const r of rows('Tracker')){if(!get('Tracker',r,'Task ID'))continue;const name=text(get('Tracker',r,'Assigned To')),person=team.filter(p=>text(get('Team Directory',p,'Active Members')).toLowerCase()===name.toLowerCase());set('Tracker',r,'Assigned Email',person.length===1?get('Team Directory',person[0],'Email'):get('Tracker',r,'Assigned Email'));
  const due=serial(get('Tracker',r,'Deadline')),complete=serial(get('Tracker',r,'Completed Date')),status=text(get('Tracker',r,'Status')).toLowerCase(),done=['completed','done'].includes(status),todayN=serial(today);
  set('Tracker',r,'Days Remaining',due===null?'':due-todayN);set('Tracker',r,'Deadline Status',status==='cancelled'?'Cancelled':due===null?'':done?(complete===null?'Completed':complete<=due?'On Time':'Late'):due<todayN?'Overdue':due===todayN?'Due Today':'On Track');
  const type=text(get('Tracker',r,'Related Record Type')),source=type==='Content'?'Planner':type==='Project'?'Project':type==='Exhibition'?'Exhibition':null,ref=text(get('Tracker',r,'Content Reference / Planner Row')),idHeader=source==='Planner'?'ID':source==='Project'?'Project ID':'Exhibition ID';
  const p=source?rows(source).find(p=>text(get(source,p,idHeader))===ref):null;
  if(p){set('Tracker',r,'Topic / Campaign',get(source,p,source==='Planner'?'Topic / Campaign':source==='Project'?'Project Name':'Exhibition Name'));if(source==='Planner'){set('Tracker',r,'Platform',get(source,p,'Platform'));set('Tracker',r,'Publish Date',get(source,p,'Publish Date'));}}
 }
 const tasks=rows('Tracker').map(r=>({id:text(get('Tracker',r,'Task ID')),owner:text(get('Tracker',r,'Assigned To')),status:text(get('Tracker',r,'Status')),deadlineStatus:text(get('Tracker',r,'Deadline Status'))})),logs=[];
 for(const r of rows('Operation Log')){const id=text(get('Operation Log',r,'Task ID')),t=tasks.find(t=>t.id.toLowerCase()===id.toLowerCase()),owner=id?t?.owner||'':'',delay=incidentDelay({original:serial(get('Operation Log',r,'Original Deadline')),revised:serial(get('Operation Log',r,'Revised Deadline')),resolved:serial(get('Operation Log',r,'Resolved Date')),status:text(get('Operation Log',r,'Resolution Status')),today:serial(today)});set('Operation Log',r,'Assigned To',owner);set('Operation Log',r,'Delay (Days)',delay);logs.push({id:text(get('Operation Log',r,'Log ID')),owner,status:text(get('Operation Log',r,'Resolution Status')),type:text(get('Operation Log',r,'Issue Type')),delay,impact:text(get('Operation Log',r,'Impact Level'))});}
 const roster=team.filter(r=>text(get('Team Directory',r,'Status'))==='Active').map(r=>get('Team Directory',r,'Display Name')).filter(Boolean);
 const perf=state['Team Performance'];if(perf)for(let i=0;i<Math.max(perf.rows.length,roster.length);i++){perf.rows[i]??=Array(perf.headers.length).fill('');const r=perf.rows[i],name=roster[i]||'';set('Team Performance',r,'Team Member',name);teamMetrics(name,tasks,logs).forEach((v,c)=>set('Team Performance',r,perf.headers[c+1],v));}
 for(const r of rows('KPI Track')){const p=projects.find(p=>get('Project',p,'Project ID')===get('KPI Track',r,'Project ID'));for(const [dest,src]of [['Project Name','Project Name'],['Start Date','Start Date'],['Deadline','End Date'],['Owner','Owner']])if(state['KPI Track'].formulas[(rows('KPI Track').indexOf(r)+2)+':'+(state['KPI Track'].headers.indexOf(dest)+1)])set('KPI Track',r,dest,p?get('Project',p,src):'');}
 if(book.measureKpis&&calculateKpis&&state['KPI Track']&&state['KPI Records']){const m=book.measureKpis(),kpis=calculateKpis(m.kpis,m.records);for(const k of kpis){const r=rows('KPI Track').find(r=>get('KPI Track',r,'KPI ID')===k.id);if(!r)continue;for(const [field,v]of Object.entries({'Calculated Current Value':k.currentValue??'','Calculated Progress (%)':k.progress??'','Calculated KPI Status':k.status,'Calculated Last Updated':k.lastUpdated||'','Calculation Notes':(k.configurationIssues||[]).join('; ')}))set('KPI Track',r,field,v);}}
}
