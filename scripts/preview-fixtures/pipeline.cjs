// Synthetic sales data for the preview harness: Sales Pipeline, Sales Performance, Itinerary, Operation, Finance.
// One deterministic master dataset (no Math.random); every name, company, email and link here is invented.
//   /api/sales-pipeline                       -> legacy-shaped rows + options (app/api/sales-pipeline/route.ts)
//   /api/sales-master?module=<name>           -> {tables,canEdit,storageProvider,canManage} (app/api/sales-master/route.ts)
//   /api/sales-performance                    -> same as module=performance
//   /api/website/requests?page=N              -> website request inbox shown above the pipeline
const {ME,PEOPLE,day,pick,pad}=require('./people.cjs');

const email=name=>(PEOPLE.find(p=>p.name.startsWith(name))||ME).email;
const SALES=[email('Somchai'),email('Anong'),email('Fah'),ME.email];
const OPS=[email('Krit'),email('Lek'),email('Tawan')];
const OWNER_CYCLE=[SALES[0],SALES[1],SALES[2],SALES[3],SALES[0],SALES[1],''];
const STATUSES=['Pipeline: New','Pipeline: Contacted','Pipeline: Proposal','Pipeline: Negotiation','Pipeline: On Hold','Winning: Confirmed','Winning: In Operation','Winning: Completed','Closed: Rejected','Closed: Cancelled'];
const OPEN_CYCLE=['Pipeline: New','Pipeline: Contacted','Pipeline: Proposal','Pipeline: Negotiation','Pipeline: Contacted','Pipeline: Proposal','Closed: Rejected','Pipeline: New','Pipeline: Proposal','Pipeline: On Hold','Pipeline: Negotiation','Pipeline: Contacted','Closed: Cancelled'];
const WIN_CYCLE=['Winning: Confirmed','Winning: In Operation','Winning: Completed','Winning: Confirmed'];
const WIN_STATUSES=['Awaiting Deposit','Deposit Paid','Fully Paid','In Operation','Completed'];
const SEGMENTS=['Corporate / CSR','Education','FIT','Government','Travel Agent'];
const TYPES=['B2B','B2C','B2G','Partner'];
const CAUSES=['Unresponsive / Lost Contact','Budget','Client Cancelled / Changed','Competitor','Postponed / Timing','Other'];
const FOLLOWUPS=[-9,0,3,null,-2,7,14,-21,1,30,0];
const WEBSITE=['unlinked','unlinked','shared','unlinked','inbound','unlinked','unlinked','shared','unlinked','unknown','inbound','unlinked'];
const CLIENTS=['Preview Travel Co.','บริษัท ตัวอย่าง จำกัด','Sample Learning Academy','Placeholder Bank PCL','มูลนิธิทดสอบเพื่อชุมชน','Demo Hotels & Resorts','Fixture University','บริษัท พรีวิว ทัวร์ จำกัด (มหาชน)','Example Energy Group','Mockup Insurance Ltd.','โรงเรียนสาธิตตัวอย่าง','Synthetic Foods (Thailand) Co., Ltd.','Testcase Department of Community Development','Prototype Media House'];
const PLACES=['Chiang Rai hill-tribe village','ชุมชนบ้านตัวอย่าง จ.เชียงใหม่','Koh Preview fishing community','Nan weaving village','ชุมชนริมคลองทดสอบ กรุงเทพฯ','Sample Bay mangrove community','Phatthalung rice-farm homestay','ชุมชนเกาะสมมติ จ.กระบี่'];
const TRIPS=['CSR day trip','2D1N team retreat','ทริปศึกษาดูงาน 3 วัน 2 คืน','Student field study','Incentive trip','กิจกรรมปลูกป่าชายเลน','Community cooking workshop','Leadership offsite'];
const LONG_TITLES=[
 'Preview Travel Co. — annual company outing 2027 with community-based tourism workshop, mangrove planting, local cooking class and overnight homestay for 180 staff across three departments (draft v4, awaiting budget approval)',
 'โครงการศึกษาดูงานการท่องเที่ยวโดยชุมชนเพื่อการพัฒนาอย่างยั่งยืน สำหรับคณะผู้บริหารและพนักงานบริษัท ตัวอย่าง จำกัด รุ่นที่ 12 ประจำปีงบประมาณ 2570 (รวมกิจกรรม CSR และที่พักโฮมสเตย์ 2 คืน)',
 'Sample-Learning-Academy_International-Baccalaureate_CAS-Week_Northern-Thailand_Community-Immersion_Programme_Grade-11_and_Grade-12_combined',
 'Fixture University × มูลนิธิทดสอบเพื่อชุมชน: joint research field trip on community enterprise, weaving cooperatives and river conservation — 5D4N, mixed Thai/English facilitation, vegetarian + halal catering required',
];
const money=n=>String(Math.round(n/500)*500);

function buildBookings(){
 const rows=[];
 const base=(i,status)=>{
  const n=rows.length,client=pick(CLIENTS,i*3+(status.startsWith('Winning')?5:0)),quoted=18000+((i*37)%47)*4500+(i%31===4?1450000:0);
  const title=i%29===3?pick(LONG_TITLES,Math.floor(i/29)+(status.startsWith('Winning')?2:0)):pick(TRIPS,i*5+1)+' · '+pick(PLACES,i*3)+(i%4===0?' — '+client:'');
  const travel=status==='Winning: Completed'?-20-(i*5)%200:status.startsWith('Closed')?-40+(i*7)%120:12+(i*11)%170;
  const follow=pick(FOLLOWUPS,i);
  return {id:'BK-PV-'+String(n+1).padStart(4,'0'),row:n+2,version:'v'+(1+i%4),website:pick(WEBSITE,i),values:{
   'Project / Inquiry':title,Client:client,Contact:pick(PEOPLE,i+3).name,Segment:pick(SEGMENTS,i),"Customer's Type":pick(TYPES,i),Status:status,Stage:status.split(': ')[1],
   'Sales Owner':pick(OWNER_CYCLE,i),'Quoted Value (THB)':i%23===11?'':money(quoted),'Approved Winning Value (THB)':'','Estimated Cost (THB)':'','Confidence %':status.startsWith('Pipeline')?String(10+(i*15)%85):'',
   'Expected Close Date':i%13===9?'':day(5+(i*4)%75),'First Contact Date':i%19===7?'':day(-15-(i*6)%240),'Next Follow-up':follow===null?'':day(follow),
   'Travel Start':i%17===5?'':day(travel),'Travel End':i%17===5?'':day(travel+1+i%4),'No. of Travellers':String(8+(i*7)%140),Prioritize:String(1+i%5),
   'Evidence / Folder Link':i%3===0?'https://drive.example.test/folders/preview-'+(n+1):'','Rejection / Cancellation Cause':'','Closed Date':'','Winning Confirmed Date':'','Confirmation Evidence':'','Winning Status':'',
   'Invoice Requirement':'','Payment Terms':'','Customer ID':'','Primary Contact ID':'','Itinerary ID':'','Operation ID':'','Is Demo':'',
   Notes:i%6===0?'ลูกค้าขอใบเสนอราคาแบบแยกรายการ · Synthetic preview note; follow up by phone after 14:00.':i%6===3?'Requested vegetarian menu and an English-speaking community guide.':''}};
 };
 // 130 pipeline-mode records (open + closed), so the default view reads "130 results".
 for(let i=0;i<130;i++){
  const status=pick(OPEN_CYCLE,i),r=base(i,status),v=r.values;
  if(status.startsWith('Closed')){v['Closed Date']=i%26===12?'':day(-3-(i*5)%300);v['Rejection / Cancellation Cause']=i%39===6?'':pick(CAUSES,i);v['Next Follow-up']=i%2?'':v['Next Follow-up'];if(i===19)v.Notes='PREDICTION: closure date unknown, estimated from the last recorded contact.';}
  if(i===41)v['Estimated Cost (THB)']='#REF!';
  rows.push(r);
 }
 // 36 winning records, confirmed across the last ~11 months so every reporting month has figures.
 for(let i=0;i<36;i++){
  const status=pick(WIN_CYCLE,i),r=base(i+200,status),v=r.values,approved=Number(v['Quoted Value (THB)']||'96000')*(0.9+(i%4)*0.04);
  v['Approved Winning Value (THB)']=i===21?'':money(approved);v['Estimated Cost (THB)']=i%9===7?'':money(approved*(0.55+(i%5)*0.05));
  v['Winning Confirmed Date']=i===16?'':day(-(i*9));v['Confirmation Evidence']=i%12===10?'':'https://drive.example.test/evidence/preview-'+(i+1)+'.pdf';
  v['Winning Status']=status==='Winning: Completed'?'Completed':status==='Winning: In Operation'?'In Operation':pick(WIN_STATUSES,i);
  v['Invoice Requirement']=pick(['Full tax invoice','Receipt only','ใบกำกับภาษีเต็มรูป'],i);v['Payment Terms']=pick(['50% deposit, balance 7 days before travel','Full payment on confirmation','มัดจำ 30% ส่วนที่เหลือชำระหลังจบทริป 30 วัน'],i);
  v['Confidence %']='100';v['First Contact Date']=v['First Contact Date']||day(-60-i*9);
  rows.push(r);
 }
 return rows;
}

const table=(sheet,rows)=>({sheet,headers:[...new Set(rows.flatMap(r=>Object.keys(r.values)))],editableHeaders:[],fieldOptions:{},rows});
const rowsOf=(prefix,list)=>list.map((values,i)=>({id:prefix+'-PV-'+String(i+1).padStart(3,'0'),row:i+2,version:'v1',values}));

function build(){
 const bookings=buildBookings(),open=bookings.filter(b=>/^Pipeline: (Proposal|Negotiation)/.test(b.values.Status)),wins=bookings.filter(b=>b.values.Status.startsWith('Winning'));
 const year=day(0).slice(0,4),month=Number(day(0).slice(5,7));

 const customers=rowsOf('CUS',CLIENTS.slice(0,8).map((name,i)=>({'Customer / Organization':name,'Customer Type':pick(TYPES,i),Segment:pick(SEGMENTS,i),'Relationship Owner':pick(SALES,i),'Relationship Status':pick(['Active','Prospect','Dormant'],i),Email:'contact'+(i+1)+'@customer.example.test',Phone:'02-555-01'+pad(i),Country:pick(['Thailand','Thailand','Singapore','Japan'],i),'Next Follow-up':day(3+i*4),Notes:''})));
 const contacts=rowsOf('CON',Array.from({length:10},(_,i)=>({'Customer ID':customers[i%8].id,'Full Name':pick(['Khun Preview','คุณตัวอย่าง ทดสอบ','Ms Sample Contact','Mr Demo Buyer','คุณสมมติ นามสกุลยาวมาก'],i)+' '+(i+1),'Job Title':pick(['HR Manager','CSR Lead','Procurement Officer','ผู้จัดการฝ่ายบุคคล'],i),Email:'person'+(i+1)+'@customer.example.test',Phone:'081-555-01'+pad(i),'Preferred Channel':pick(['Email','LINE','Phone'],i),'Primary Contact':i<8?'Yes':'No','Next Follow-up':'',Notes:''})));
 bookings.forEach((b,i)=>{if(i%3===0){const c=customers[(i/3)%8];b.values['Customer ID']=c.id;b.values['Primary Contact ID']=contacts[(i/3)%8].id;}});
 bookings[4].values['Customer ID']='CUS-PV-999'; // deliberate broken link for the quality panel

 const STAGES=['Assigned','In Progress','Draft Ready','Sent to Sales','Revision Requested','Finalized'];
 const itinSources=[...open.slice(0,7),...wins.slice(0,5)];
 const itineraries=rowsOf('ITIN',itinSources.map((b,i)=>{const stage=i>=7?(i%2?'Finalized':'Sent to Sales'):pick(STAGES,i);return {'Booking ID':b.id,'Itinerary Title':b.values['Project / Inquiry'],Destination:pick(PLACES,i),'Trip Start':b.values['Travel Start'],'Trip End':b.values['Travel End'],Pax:b.values['No. of Travellers'],'Draft Owner':i===5?'':pick(OPS,i),'Draft Due':i===9?'':day([-4,2,5,-1,9,12,3,-6,6,0,15,-2][i]),'Final Due':day(10+i*2),'Brief / Requirements':pick(['Community-led activities, lunch by the local cooking group, max 2 hours travel from the hotel.','ต้องการกิจกรรม CSR ครึ่งวัน และอาหารฮาลาล','Focus on weaving cooperative and youth guides; include rain plan.'],i),Notes:i%4===0?'Version notes: transport changed to two vans.':'','Current Stage':stage,Version:String(1+i%3),'Itinerary Link':['Assigned','In Progress'].includes(stage)?'':'https://drive.example.test/itinerary/preview-'+(i+1)+'.pdf','Quotation Link':stage==='Finalized'?'https://drive.example.test/quotation/preview-'+(i+1)+'.pdf':''};}));
 itineraries.forEach((it,i)=>{itinSources[i].values['Itinerary ID']=it.id;it.website=itinSources[i].website;});

 const OP_STAGES=['Planning','Supplier Booking','Ready','In Progress','Completed','Not Started','Completed','Planning'];
 const opSources=wins.slice(0,8);
 const operations=rowsOf('OP',opSources.map((b,i)=>{const sell=Number(b.values['Approved Winning Value (THB)'])||0;return {'Booking ID':b.id,'Itinerary ID':b.values['Itinerary ID'],'Trip Name':b.values['Project / Inquiry'],'OP Owner':i===6?'':pick(OPS,i),Guide:pick(['Community guide A (synthetic)','ไกด์ชุมชนตัวอย่าง','To be assigned'],i),'Trip Start':i===3?day(-2):b.values['Travel Start'],'Trip End':i===3?day(-1):b.values['Travel End'],Pax:b.values['No. of Travellers'],'Supplier Confirmation':pick(['Confirmed','Pending','Partially confirmed'],i),'Transport Status':pick(['Booked','Quoted','Not started'],i),'Accommodation Status':pick(['Booked','Not required','Pending'],i),'Guide Status':pick(['Confirmed','Pending'],i),'Quotation Link':'','Invoice Link':'','Slip / Receipt Link':'','Payment Due':day(4+i*3),'Payment Status':pick(['Deposit paid','Unpaid','Paid'],i),'Operation Stage':OP_STAGES[i],Remarks:i%3===0?'Synthetic remark: confirm boat schedule with the community.':'','Direct Cost (THB)':i%4===3?'':money(sell*0.6),'Selling (THB)':sell?String(sell):''};}));
 operations.forEach((op,i)=>{opSources[i].values['Operation ID']=op.id;op.website=opSources[i].website;});

 const TASKS=['Confirm homestay rooms','จองรถตู้ 2 คัน','Send final headcount to the community','Prepare welcome briefing (TH/EN)','Collect dietary requirements','ออกใบแจ้งหนี้มัดจำ','Brief community guides','Arrange travel insurance for all participants and upload the policy schedule to the booking folder'];
 const tasks=rowsOf('TASK',Array.from({length:14},(_,i)=>{const op=operations[i%8];return {'Booking ID':op.values['Booking ID'],'Operation ID':op.id,'Task Type':pick(['Supplier','Logistics','Follow-up','Finance'],i),Task:pick(TASKS,i),Owner:i===9?'':pick(OPS,i),'Assigned Date':day(-10+i),'Due Date':day([-5,-1,0,2,4,7,-3,10,1,14,-8,3,6,21][i]),Priority:pick(['High','Medium','Low'],i),Status:pick(['To Do','In Progress','Waiting','Done','To Do','Done','Cancelled'],i),'Evidence Link':'',Remarks:''};}));

 const invSources=wins.filter(b=>b.values['Approved Winning Value (THB)']&&b.values['Winning Confirmed Date']).slice(0,10);
 const invoices=rowsOf('INV',invSources.map((b,i)=>{const amount=Number(b.values['Approved Winning Value (THB)']),paid=i%3===0?amount:i%3===1?amount/2:0;return {'Booking ID':b.id,'Invoice Number':'INV-PV-'+year+'-'+String(i+1).padStart(3,'0'),'Invoice Date':b.values['Winning Confirmed Date'],'Invoice Amount (THB)':String(amount),'VAT (THB)':money(amount*0.07),'WHT (THB)':money(amount*0.03),'Invoice Type':pick(['Deposit','Final','Full'],i),'Payment Due Date':day(-(i*9)+14),'Document Status (Finance)':pick(['Issued','Issued','Sent','Draft'],i),'Document Folder':'','Computed Payment State':paid===amount?'Paid':paid?'Partially paid':'Unpaid','Balance Due (THB)':String(amount-paid),Notes:''};}));
 const payments=rowsOf('PAY',invoices.filter((_,i)=>i%3!==2).map((inv,i)=>({'Booking ID':inv.values['Booking ID'],'Invoice ID (optional)':inv.id,'Payment Date':inv.values['Invoice Date'],'Amount Received (THB)':String(Number(inv.values['Invoice Amount (THB)'])-Number(inv.values['Balance Due (THB)'])),'Payment Method':pick(['Bank transfer','PromptPay','Cheque'],i),'Transaction Reference':'PV-TXN-'+String(1000+i),'Evidence Link':'','Payment Type':pick(['Deposit','Final'],i),'Reconciliation Status':pick(['Reconciled','Pending review','Verified'],i),Notes:''})));

 const events=rowsOf('EVT',[
  ...wins.slice(0,12).filter(b=>b.values['Winning Confirmed Date']).map(b=>({'Booking ID':b.id,'Recorded At':b.values['Winning Confirmed Date']+'T10:30:00+07:00','Effective Date':b.values['Winning Confirmed Date'],'Event Type':'Status change','Previous Status':'Pipeline: Negotiation','New Status':'Winning: Confirmed','Previous Value (THB)':b.values['Quoted Value (THB)'],'New Value (THB)':b.values['Approved Winning Value (THB)'],Owner:b.values['Sales Owner']||SALES[0],Reason:''})),
  ...itineraries.filter(it=>it.values['Itinerary Link']).map((it,i)=>({'Booking ID':it.values['Booking ID'],'Recorded At':day(-6+i)+'T15:00:00+07:00','Effective Date':day(-6+i),'Event Type':'Itinerary version','Previous Status':'','New Status':'','Previous Value (THB)':'','New Value (THB)':'',Owner:it.values['Draft Owner']||OPS[0],Reason:JSON.stringify({recordId:it.id,comment:pick(['Draft uploaded for Sales review.','ปรับเวลาเดินทางตามที่ลูกค้าขอ'],i),after:{Version:it.values.Version,'Itinerary Link':it.values['Itinerary Link']}})})),
 ]);

 const ownerPipeline=n=>JSON.stringify({owners:Object.fromEntries(SALES.map((o,k)=>[o,{pipeline:Math.round(n/(k+2)),confirmed:0}]))});
 const targets=rowsOf('TGT',[...Array.from({length:12},(_,m)=>({Year:year,Month:String(m+1),'Owner / Team':'All Sales','Monthly Winning Goal (THB)':String(300000+((m*5)%4)*100000),'Monthly Pipeline Goal (THB)':String(2400000+(m%3)*400000),Notes:''})),
  ...SALES.slice(0,2).map((o,k)=>({Year:year,Month:String(month),'Owner / Team':o,'Monthly Winning Goal (THB)':String(120000+k*40000),'Monthly Pipeline Goal (THB)':'',Notes:'Synthetic owner target'}))]);
 const snapshots=rowsOf('SNAP',Array.from({length:Math.max(0,month-1)},(_,m)=>{const total=3200000+((m*7)%5)*640000,key=year+'-'+pad(m+1),last=new Date(Date.UTC(Number(year),m+1,0)).getUTCDate();return {'Month (1st day)':key+'-01','Snapshot As Of':key+'-'+pad(last),'Active Pipeline Value (THB)':String(total),Notes:ownerPipeline(total)};}));

 const settings=rowsOf('SET',[...STATUSES.map(v=>['Status',v]),...SEGMENTS.map(v=>['Segment',v]),...TYPES.map(v=>["Customer's Type",v]),...WIN_STATUSES.map(v=>['Winning Status',v]),['Segment','Legacy segment (inactive)','No']].map(([Category,Value,Active='Yes'])=>({Category,Value,Active})));

 const tables={'SALES PIPELINE':table('SALES PIPELINE',bookings),CUSTOMERS:table('CUSTOMERS',customers),CONTACTS:table('CONTACTS',contacts),SETTINGS:table('SETTINGS',settings),TARGETS:table('TARGETS',targets),'STATUS EVENTS':table('STATUS EVENTS',events),'MONTH-END SNAPSHOTS':table('MONTH-END SNAPSHOTS',snapshots),INVOICES:table('INVOICES',invoices),PAYMENTS:table('PAYMENTS',payments),'ITINERARY BOARD':table('ITINERARY BOARD',itineraries),'TOUR OPERATIONS':table('TOUR OPERATIONS',operations),'TASKS & FOLLOWUPS':table('TASKS & FOLLOWUPS',tasks),'AI RECOMMENDATIONS':table('AI RECOMMENDATIONS',[])};
 return tables;
}

// Same sheet sets as `modules` in app/api/sales-master/route.ts.
const MODULES={pipeline:['SALES PIPELINE','CUSTOMERS','CONTACTS','SETTINGS'],performance:['SALES PIPELINE','TARGETS','STATUS EVENTS','MONTH-END SNAPSHOTS','INVOICES'],salesItinerary:['ITINERARY BOARD','SALES PIPELINE','STATUS EVENTS'],operationsItinerary:['ITINERARY BOARD','SALES PIPELINE','STATUS EVENTS'],operation:['TOUR OPERATIONS','TASKS & FOLLOWUPS','ITINERARY BOARD','SALES PIPELINE','STATUS EVENTS'],projects:['TOUR OPERATIONS','TASKS & FOLLOWUPS','SALES PIPELINE'],reports:['TOUR OPERATIONS','TASKS & FOLLOWUPS','SALES PIPELINE'],finance:['INVOICES','PAYMENTS','SALES PIPELINE'],recommendations:['AI RECOMMENDATIONS']};
const master=name=>{const sheets=MODULES[name];if(!sheets)return {__status:400,body:{error:'Unknown workspace'}};const tables=build();return {ok:true,tables:Object.fromEntries(sheets.map(s=>[s,tables[s]])),canEdit:true,storageProvider:'supabase',canManage:true};};

// Mirrors legacyBooking() in lib/sales-master/legacy.ts (old sheet column names layered over the master names).
const ALIASES={'Project Owner':'Sales Owner','Project Value':'Quoted Value (THB)','Travel Date':'Travel Start',Folder:'Evidence / Folder Link','Follow up date':'Next Follow-up',Note:'Notes','Booking Date':'Winning Confirmed Date','Rejection Cause':'Rejection / Cancellation Cause'};
const legacy=row=>({...row,values:{...row.values,...Object.fromEntries(Object.entries(ALIASES).map(([old,name])=>[old,row.values[name]||''])),'Project Value':/^Winning:/.test(row.values.Status)?row.values['Approved Winning Value (THB)']||'':row.values['Quoted Value (THB)']||''}});
function pipeline(){
 const tables=build(),rows=tables['SALES PIPELINE'].rows,options={};
 for(const row of tables.SETTINGS.rows){const v=row.values;if(/^(yes|true)$/i.test(v.Active||'')&&v.Category&&v.Value)(options[v.Category]||(options[v.Category]=[])).push(v.Value);}
 options['Project Owner']=[...new Set(rows.map(r=>r.values['Sales Owner']).filter(Boolean))];
 return {ok:true,sheet:'SALES PIPELINE',headerRow:1,rows:rows.map(legacy),options,emails:options['Project Owner']};
}

function websiteRequests(params){
 const booked=build()['SALES PIPELINE'].rows.filter(r=>r.website==='shared'||r.website==='inbound');
 const lead=(i,extra)=>({id:'web-preview-'+(i+1),kind:'private',slug:'preview-trip-'+(i+1),day:day(20+i*9),guests:4+i*6,minimum:2,name:pick(['Preview Guest','คุณตัวอย่าง ผู้สนใจ','Sample Organiser','Demo Teacher','Placeholder Planner','คุณทดสอบ ระบบ'],i),email:'guest'+(i+1)+'@visitor.example.test',phone:'080-555-01'+pad(i),note:pick(['Looking for a weekend community stay with cooking class.','ต้องการทริป CSR สำหรับพนักงานประมาณ 40 คน งบประมาณต่อหัวไม่เกิน 2,500 บาท','Can you include a halal lunch and a short weaving workshop?'],i),title:pick(TRIPS,i)+' · '+pick(PLACES,i+2),body:'',images:'[]',amount:0,share:'',confirmed:0,revision:1+i,booking:'',order_id:'',created:Date.now()-i*36e5,people:4+i*6,has_pdf:0,...extra});
 const items=[lead(0),lead(1,{title:LONG_TITLES[3]}),lead(2,{kind:'interest',minimum:12,people:9}),lead(3,{booking:booked[0].id}),lead(4,{booking:booked[1].id,share:'previewshare0001',amount:4850000,body:'Day 1 · Arrival and community welcome\nDay 2 · Weaving workshop and farewell lunch'}),lead(5,{booking:booked[2].id,share:'previewshare0002',amount:12600000,confirmed:1,order_id:'ORD-PV-0001'})];
 return {items,page:Math.max(0,Math.min(0,Number(params&&params.get('page'))||0)),total:items.length,fresh:items.filter(l=>!l.booking).length,library:[{name:'Preview community (no photos in preview)',images:[]}],edit:true};
}

// Operations and Invoices & Payments (paid website bookings). Invented records only.
function deliveryDay(offset){return new Date(Date.now()+offset*86400000).toISOString().slice(0,10);}
function operationsTrips(){
 const b=(id,customer,people,confirmed,owner,amount,check=false)=>({id,customer,people,confirmed,check,owner,amount});
 return {today:deliveryDay(0),trips:[
  {key:'standard:chiang-rai-tea|',flow:'standard',slug:'chiang-rai-tea',title:'Chiang Rai tea village day',date:'',people:2,amount:360000,currency:'thb',bookings:[b('LA-PREVIEW-01','Preview Guest A',2,false,'sale1',360000)],owners:['sale1'],projectId:'',seatsMax:null,stage:'confirm',next:'Agree the travel date with the customer, then set it on the booking.'},
  {key:'join:doi-tung-stars|'+deliveryDay(3),flow:'join',slug:'doi-tung-stars',title:'Doi Tung stargazing',date:deliveryDay(3),people:9,amount:1710000,currency:'thb',bookings:[b('LA-PREVIEW-02','Preview Guest B',4,true,'sale1',760000),b('LA-PREVIEW-03','Preview Guest C',3,false,'sale2',570000),b('LA-PREVIEW-04','Preview Guest D',2,true,'sale2',380000)],owners:['sale1','sale2'],projectId:'PRJ-PREVIEW-1',seatsMax:12,stage:'confirm',next:'Confirm 1 booking with the customer, then set the booking\'s Follow-up to Confirmed.'},
  {key:'private:LA-PREVIEW-05',flow:'private',slug:'private',title:'Family tour, Chiang Mai',date:deliveryDay(9),people:5,amount:4850000,currency:'thb',bookings:[b('LA-PREVIEW-05','Preview Guest E',5,true,'sale1',4850000)],owners:['sale1'],projectId:'PRJ-PREVIEW-2',seatsMax:null,stage:'ready',next:'Confirmed. Book the guide, transport and suppliers in the Project\'s tasks.'},
  {key:'standard:bangkok-canal|'+deliveryDay(-4),flow:'standard',slug:'bangkok-canal',title:'Bangkok canal community walk',date:deliveryDay(-4),people:2,amount:240000,currency:'thb',bookings:[b('LA-PREVIEW-06','Preview Guest F',2,true,'sale2',240000)],owners:['sale2'],projectId:'',seatsMax:null,stage:'feedback',next:'Trip done. Customers can leave feedback from My trips. Record supplier costs in the Project.'},
 ]};
}
function financePayments(){
 const r=(id,date,customer,trip,travel,amount,state,projectId)=>({id,date,customer,trip,travel,amount,currency:'thb',state,projectId});
 const received=[r('LA-PREVIEW-05',deliveryDay(-1)+'T04:00:00Z','Preview Guest E','Family tour, Chiang Mai',deliveryDay(9),4850000,'paid','PRJ-PREVIEW-2'),r('LA-PREVIEW-03',deliveryDay(-2)+'T04:00:00Z','Preview Guest C','Doi Tung stargazing',deliveryDay(3),570000,'check','PRJ-PREVIEW-1'),r('LA-PREVIEW-01',deliveryDay(-3)+'T04:00:00Z','Preview Guest A','Chiang Rai tea village day','',360000,'paid','')];
 return {today:deliveryDay(0),received,awaiting:[{key:'request:preview-q1',customer:'Preview Company',trip:'Team retreat, Nan',travel:deliveryDay(30),amount:12000000,state:'Quote sent. Waiting for the customer.',href:'/quotations'}],totals:{thisMonth:5210000,awaiting:12000000,toCheck:1,noProject:1}};
}

exports.handle=(pathname,params)=>{
 if(pathname==='/api/operations/trips')return operationsTrips();
 if(pathname==='/api/finance/payments')return financePayments();
 if(pathname==='/api/sales-pipeline')return pipeline();
 if(pathname==='/api/sales-performance')return master('performance');
 if(pathname==='/api/sales-master')return master((params&&params.get('module'))||'pipeline');
 if(pathname==='/api/website/requests')return websiteRequests(params);
 return undefined;
};
