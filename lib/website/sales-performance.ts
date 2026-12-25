import 'server-only';
// Sales Performance on D1: paid website bookings, published proposals, sales targets and month-end pipeline snapshots.
import {requests,today} from './requests';
import {orderTable} from './orders';
import {performanceRows,performanceTables,pipelineSnapshot,parseTarget,type MonthSnapshot,type PerformanceOrder,type PerformanceRequest,type SalesTarget} from './sales-performance-model';

const SCHEMA=[
 `CREATE TABLE IF NOT EXISTS sales_targets (year INTEGER NOT NULL, month INTEGER NOT NULL, owner_key TEXT NOT NULL, owner_team TEXT NOT NULL,
  winning_goal REAL, pipeline_goal REAL, notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY(year,month,owner_key))`,
 `CREATE TABLE IF NOT EXISTS sales_month_snapshots (month TEXT PRIMARY KEY, as_of TEXT NOT NULL, pipeline_value REAL NOT NULL, owners TEXT NOT NULL)`,
];
async function db(){const d=await requests();for(const s of SCHEMA)await d.prepare(s).run();return d;}

const ORDERS=`SELECT o.id,o.payment,o.handling,o.trip_title,o.quantity,o.amount,o.currency,o.customer_name,o.paid_at,o.created_at,o.updated_at,
 coalesce(nullif(l.booking,''),r.booking,'') AS owner FROM website_orders o LEFT JOIN website_order_links l ON l.order_id=o.id LEFT JOIN website_requests r ON r.order_id=o.id
 WHERE o.payment IN ('paid','review') OR o.handling='cancelled'`;
const REQUESTS=`SELECT id,kind,title,name,amount,share,confirmed,order_id,created,booking FROM website_requests WHERE share<>'' OR kind LIKE 'cancelled-%'`;

export async function salesPerformance(){
 const d=await db();await orderTable();
 const [orders,asked,targets]=await Promise.all([
  d.prepare(ORDERS).all<PerformanceOrder>(),
  d.prepare(REQUESTS).all<PerformanceRequest>(),
  d.prepare('SELECT year,month,owner_team,winning_goal,pipeline_goal,notes,revision FROM sales_targets ORDER BY year,month,owner_team').all<SalesTarget>(),
 ]);
 const rows=performanceRows(orders.results||[],asked.results||[]);
 // This month's snapshot follows the live pipeline; when the month ends it keeps its last value for the report.
 const day=today(),snap=pipelineSnapshot(rows);
 await d.prepare('INSERT INTO sales_month_snapshots(month,as_of,pipeline_value,owners) VALUES (?,?,?,?) ON CONFLICT(month) DO UPDATE SET as_of=excluded.as_of,pipeline_value=excluded.pipeline_value,owners=excluded.owners WHERE excluded.as_of>=sales_month_snapshots.as_of')
  .bind(day.slice(0,7),day,snap.value,snap.owners).run().catch(()=>null);
 const snapshots=(await d.prepare('SELECT month,as_of,pipeline_value,owners FROM sales_month_snapshots ORDER BY month').all<MonthSnapshot>()).results||[];
 return {tables:performanceTables(rows,targets.results||[],snapshots),targetCount:(targets.results||[]).length};
}

export class TargetError extends Error{constructor(message:string,public status=400){super(message);}}

/** Save one monthly target. A changed target needs the revision it was read at, so two editors never overwrite each other. */
export async function saveTarget(actor:string,input:{id?:unknown;expectedVersion?:unknown;changes?:unknown}){
 const changes=(input.changes&&typeof input.changes==='object'?input.changes:{}) as Record<string,unknown>;
 let t;try{t=parseTarget(changes);}catch(e){throw new TargetError(e instanceof Error?e.message:'Check the target.');}
 const d=await db(),key=t.owner_team.toLowerCase(),now=new Date().toISOString();
 if(input.id){
  let prior:[string,string,string];try{prior=JSON.parse(String(input.id));}catch{throw new TargetError('Choose a target.');}
  const r=await d.prepare('UPDATE sales_targets SET year=?,month=?,owner_key=?,owner_team=?,winning_goal=?,pipeline_goal=?,notes=?,revision=revision+1,updated_by=?,updated_at=? WHERE year=? AND month=? AND owner_key=? AND revision=?')
   .bind(t.year,t.month,key,t.owner_team,t.winning_goal,t.pipeline_goal,t.notes,actor,now,Number(prior[0]),Number(prior[1]),prior[2],Number(input.expectedVersion)).run()
   .catch(()=>{throw new TargetError('A target for that month and owner already exists.',409);});
  if(r.meta.changes!==1)throw new TargetError('This target changed meanwhile. Reload and try again.',409);
  return;
 }
 const r=await d.prepare('INSERT OR IGNORE INTO sales_targets(year,month,owner_key,owner_team,winning_goal,pipeline_goal,notes,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
  .bind(t.year,t.month,key,t.owner_team,t.winning_goal,t.pipeline_goal,t.notes,actor,now).run();
 if(r.meta.changes!==1)throw new TargetError('A target for that month and owner already exists. Choose it to change it.',409);
}

/**
 * Copy the targets kept in the retired Sales store, once, before that store is deleted. Only rows not already in D1
 * are added; nothing in the old store is changed. Run by a person from the page, never automatically.
 */
export async function importOldTargets(actor:string){
 const {callMaster}=await import('@/lib/sales-master/server');
 const {getRole}=await import('@/lib/access');
 const r=await callMaster({action:'read',module:'performance',sheets:['TARGETS'],actor,role:await getRole(actor)},{fresh:true}) as {tables?:Record<string,{rows:{values:Record<string,string>}[]}>};
 const old=r.tables?.TARGETS?.rows||[],d=await db(),now=new Date().toISOString();let added=0,skipped=0;
 for(const row of old){
  let t;try{t=parseTarget(row.values);}catch{skipped++;continue;}
  const done=await d.prepare('INSERT OR IGNORE INTO sales_targets(year,month,owner_key,owner_team,winning_goal,pipeline_goal,notes,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .bind(t.year,t.month,t.owner_team.toLowerCase(),t.owner_team,t.winning_goal,t.pipeline_goal,(t.notes?t.notes+' · ':'')+'Copied from the old Sales store',actor,now).run();
  if(done.meta.changes===1)added++;else skipped++;
 }
 return {found:old.length,added,skipped};
}
