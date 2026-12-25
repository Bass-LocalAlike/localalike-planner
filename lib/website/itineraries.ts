import 'server-only';
// Itinerary requests on D1 (replaces the ITINERARY BOARD of the retired Sales store).
import {requests} from './requests';
import {orderTable} from './orders';
import {applyAction,bookingRow,eventRow,itineraryRow,ItineraryError,type BookingSource,type Itinerary,type ItineraryEvent,type Workspace} from './itinerary-model';

const SCHEMA=[
 `CREATE TABLE IF NOT EXISTS itineraries (id TEXT PRIMARY KEY, booking_id TEXT NOT NULL UNIQUE, title TEXT NOT NULL DEFAULT '', destination TEXT NOT NULL DEFAULT '',
  trip_start TEXT NOT NULL DEFAULT '', trip_end TEXT NOT NULL DEFAULT '', pax TEXT NOT NULL DEFAULT '', brief_owner TEXT NOT NULL DEFAULT '', draft_owner TEXT NOT NULL DEFAULT '',
  draft_due TEXT NOT NULL DEFAULT '', client_feedback_due TEXT NOT NULL DEFAULT '', final_due TEXT NOT NULL DEFAULT '', brief TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'Assigned', version INTEGER NOT NULL DEFAULT 1, itinerary_link TEXT NOT NULL DEFAULT '', quotation_link TEXT NOT NULL DEFAULT '',
  client_approved TEXT NOT NULL DEFAULT 'Pending', revision INTEGER NOT NULL DEFAULT 1, last_write TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS itinerary_events (id TEXT PRIMARY KEY, itinerary_id TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 0, itinerary_link TEXT NOT NULL DEFAULT '')`,
 'CREATE INDEX IF NOT EXISTS itinerary_events_by_record ON itinerary_events(itinerary_id,at)',
];
async function db(){const d=await requests();for(const s of SCHEMA)await d.prepare(s).run();return d;}
const COLUMNS='id,booking_id,title,destination,trip_start,trip_end,pax,brief_owner,draft_owner,draft_due,client_feedback_due,final_due,brief,notes,stage,version,itinerary_link,quotation_link,client_approved,revision,created_at,updated_at';

// Trips Sales arranges (website requests that are not withdrawn or plain interest) and paid website bookings.
const BOOKINGS=`SELECT id,title,name AS client,day,guests,kind,booking AS owner FROM website_requests WHERE kind NOT LIKE 'cancelled-%' AND kind<>'interest'
 UNION ALL SELECT o.id,o.trip_title,o.customer_name,o.travel_date,o.quantity,'website booking',coalesce(nullif(l.booking,''),'') FROM website_orders o
 LEFT JOIN website_order_links l ON l.order_id=o.id WHERE o.payment IN ('paid','review') AND o.handling<>'cancelled' AND NOT EXISTS (SELECT 1 FROM website_requests r WHERE r.order_id=o.id)`;

export async function itineraryBoard(){
 const d=await db();await orderTable();
 const [rows,events,bookings]=await Promise.all([
  d.prepare(`SELECT ${COLUMNS} FROM itineraries ORDER BY updated_at DESC LIMIT 2000`).all<Itinerary>(),
  d.prepare('SELECT id,itinerary_id,at,actor,action,comment,version,itinerary_link FROM itinerary_events ORDER BY at DESC LIMIT 5000').all<ItineraryEvent>(),
  d.prepare(`SELECT * FROM (${BOOKINGS}) ORDER BY day DESC LIMIT 1500`).all<BookingSource>(),
 ]);
 const list=rows.results||[];
 return {tables:{
  'ITINERARY BOARD':{sheet:'ITINERARY BOARD',headers:[],rows:list.map(itineraryRow)},
  'SALES PIPELINE':{sheet:'SALES PIPELINE',headers:[],rows:(bookings.results||[]).map(bookingRow)},
  'STATUS EVENTS':{sheet:'STATUS EVENTS',headers:[],rows:(events.results||[]).map(eventRow)},
 },count:list.length};
}

export async function itineraryExists(id:string){
 const d=await db();return !!await d.prepare('SELECT 1 FROM itineraries WHERE id=?').bind(id).first();
}

/** Run one workflow action against the revision the person read. Nothing changes unless that revision is still current. */
export async function itineraryAction(workspace:Workspace,actor:string,manager:boolean,body:Record<string,unknown>){
 const d=await db(),id=String(body.id||''),now=new Date().toISOString(),write=crypto.randomUUID();
 const current=id?await d.prepare(`SELECT ${COLUMNS} FROM itineraries WHERE id=?`).bind(id).first<Itinerary>():null;
 if(id&&!current)throw new ItineraryError('This itinerary no longer exists. Refresh the list.',404);
 if(current&&String(current.revision)!==String(body.expectedVersion))throw new ItineraryError('Record changed; refresh before saving.',409);
 const booking=String(body.bookingId||'').trim();
 const taken=!current&&booking?!!await d.prepare('SELECT 1 FROM itineraries WHERE booking_id=?').bind(booking).first():false;
 if(!current&&booking&&!await d.prepare(`SELECT 1 FROM (${BOOKINGS}) WHERE id=?`).bind(booking).first())throw new ItineraryError('Choose a booking from the list.');
 const {columns,event}=applyAction({workspace,action:String(body.action||''),actor,manager,current,booking,changes:body.changes,version:body.version as never,decision:body.decision,comment:body.comment,bookingTaken:taken});
 const recordId=current?.id||'ITN-'+crypto.randomUUID().slice(0,8).toUpperCase();
 const history=d.prepare(`INSERT INTO itinerary_events(id,itinerary_id,at,actor,action,comment,version,itinerary_link) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM itineraries WHERE id=? AND last_write=?)`)
  .bind(crypto.randomUUID(),recordId,now,actor,event.action,event.comment,event.version,event.itinerary_link,recordId,write);
 const keys=Object.keys(columns);
 if(!current){
  const r=await d.batch([d.prepare(`INSERT OR IGNORE INTO itineraries(id,${keys.join(',')},last_write,created_at,updated_at) VALUES (?,${keys.map(()=>'?').join(',')},?,?,?)`).bind(recordId,...keys.map(k=>columns[k as keyof Itinerary]),write,now,now),history]);
  if(r[0].meta.changes!==1)throw new ItineraryError('This booking already has an itinerary. Use the existing request.',409);
 }else{
  const r=await d.batch([d.prepare(`UPDATE itineraries SET ${keys.map(k=>k+'=?').join(',')}${keys.length?',':''}revision=revision+1,last_write=?,updated_at=? WHERE id=? AND revision=?`)
   .bind(...keys.map(k=>columns[k as keyof Itinerary]),write,now,recordId,current.revision),history]);
  if(r[0].meta.changes!==1)throw new ItineraryError('Record changed; refresh before saving.',409);
 }
 const saved=await d.prepare(`SELECT ${COLUMNS} FROM itineraries WHERE id=?`).bind(recordId).first<Itinerary>();
 return {item:saved?itineraryRow(saved,0):null};
}

/**
 * Copy itinerary requests and their history from the retired Sales store, once, before it is deleted. Keeps their
 * IDs, so uploaded documents stay reachable. Requests already here (same ID or booking) are kept as they are; the old
 * store is not changed. Run by a person from the page, never automatically.
 */
export async function importOldItineraries(actor:string,role:string|null){
 const {callMaster}=await import('@/lib/sales-master/server');
 type Old={id:string;version:string;values:Record<string,string>};
 const r=await callMaster({action:'read',module:'salesItinerary',sheets:['ITINERARY BOARD','STATUS EVENTS'],actor,role},{fresh:true}) as {tables?:Record<string,{rows:Old[]}>};
 const rows=(r.tables?.['ITINERARY BOARD']?.rows||[]).filter(x=>!/^ITIN-DEMO-|^DEMO-/i.test(x.id)&&!/^(yes|true)$/i.test(x.values['Is Demo']||'')),events=r.tables?.['STATUS EVENTS']?.rows||[];
 const d=await db(),now=new Date().toISOString();let added=0,skipped=0,history=0;
 for(const x of rows){
  const v=x.values,booking=v['Booking ID']||'old:'+x.id;
  const done=await d.prepare(`INSERT OR IGNORE INTO itineraries(id,booking_id,title,destination,trip_start,trip_end,pax,brief_owner,draft_owner,draft_due,client_feedback_due,final_due,brief,notes,stage,version,itinerary_link,quotation_link,client_approved,created_at,updated_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(x.id,booking,v['Itinerary Title']||'',v.Destination||'',(v['Trip Start']||'').slice(0,10),(v['Trip End']||'').slice(0,10),v.Pax||'',
   (v['Brief Owner']||'').toLowerCase(),(v['Draft Owner']||'').toLowerCase(),(v['Draft Due']||'').slice(0,10),(v['Client Feedback Due']||'').slice(0,10),(v['Final Due']||'').slice(0,10),
   v['Brief / Requirements']||'',v.Notes||'',v['Current Stage']||'Assigned',Number(v.Version)||1,v['Itinerary Link']||'',v['Quotation Link']||'',v['Client Approved']||'Pending',now,now).run();
  if(done.meta.changes!==1){skipped++;continue;}
  added++;
  for(const e of events){
   let audit:{recordId?:string;comment?:string;after?:Record<string,string>}={};try{audit=JSON.parse(e.values.Reason||'{}');}catch{continue;}
   if(audit.recordId!==x.id)continue;
   const at=Date.parse(e.values['Recorded At']||'');
   await d.prepare('INSERT OR IGNORE INTO itinerary_events(id,itinerary_id,at,actor,action,comment,version,itinerary_link) VALUES (?,?,?,?,?,?,?,?)')
    .bind('old:'+e.id,x.id,Number.isFinite(at)?new Date(at).toISOString():now,e.values.Owner||'',e.values['Event Type']||'Recorded',audit.comment||'',Number(audit.after?.Version)||0,audit.after?.['Itinerary Link']||'').run();
   history++;
  }
  await d.prepare("INSERT INTO itinerary_events(id,itinerary_id,at,actor,action) VALUES (?,?,?,?,'itinerary.import')").bind(crypto.randomUUID(),x.id,now,actor).run();
 }
 return {found:rows.length,added,skipped,history};
}

/** One itinerary for record sharing: only the shareable fields, with the revision as its version. */
export async function itineraryForSharing(id:string){
 const d=await db();
 return d.prepare('SELECT id,title,destination,trip_start,trip_end,pax,version,stage,revision FROM itineraries WHERE id=?').bind(id).first<{id:string;title:string;destination:string;trip_start:string;trip_end:string;pax:string;version:number;stage:string;revision:number}>();
}
