// Preview fixtures: Team Management (/team), Roles (/roles), the generic company-database modules, Connections and
// Link Tracker. Everything here is synthetic; shapes mirror app/api/marketing-operations, app/api/roles,
// app/api/roles/department-acceptance, app/api/meta/status and app/api/tracked-links.
const fs=require('fs'),path=require('path');
const {ME,PEOPLE,day,iso,pick,pad}=require('./people.cjs');

// ---------- page permissions (mirror of lib/page-permissions.ts) ----------
const FALLBACK_KEYS=["workspace.projects","workspace.sharing","marketing.partnerships","executive.dashboard","workspace.tasks","workspace.approvals","marketing.advertisement","operations.bookings","operations.partners","operations.incidents","finance.budgets","finance.expenses","finance.invoices","people.directory","people.leave","resources.policies","resources.documents","overview","marketing.ugc","ugc.approve","ugc.finance","marketing.overview","marketing.chats","marketing.campaign","marketing.content_studio","marketing.outsource","marketing.calendar","marketing.join_tour","marketing.leads","marketing.ideation","marketing.competition","marketing.reports","marketing.projects","marketing.exhibitions","marketing.tasks","marketing.team","marketing.operation_log","marketing.engagement","marketing.assign","marketing.post_today","marketing.link_tracker","marketing.comments","marketing.performance","marketing.assets","marketing.website","website.bookings","sales.performance","sales.pipeline","sales.itinerary","project.performance","project.operation","project.reports","project.marketing_tracks","settings.roles","settings.connections"];
function pageKeys(){try{const source=fs.readFileSync(path.join(__dirname,'..','..','lib','page-permissions.ts'),'utf8'),block=/PAGE_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/.exec(source),keys=block?block[1].match(/"[^"]+"/g).map(s=>s.slice(1,-1)):[];return keys.length>20?keys:FALLBACK_KEYS;}catch{return FALLBACK_KEYS;}}
const PAGE_KEYS=pageKeys();
const all=level=>Object.fromEntries(PAGE_KEYS.map(key=>[key,level]));
const known=entries=>Object.fromEntries(Object.entries(entries).filter(([key])=>PAGE_KEYS.includes(key)));
const preset=entries=>({...all('none'),overview:'read',...known(entries)});
const grant=(keys,level)=>Object.fromEntries(keys.map(key=>[key,level]));
const marketingAll=PAGE_KEYS.filter(key=>key.startsWith('marketing.')),projectAll=PAGE_KEYS.filter(key=>key.startsWith('project.'));
const ROLE_PERMISSIONS={
 owner:all('edit'),admin:all('edit'),
 marketing_head:preset({...grant(marketingAll,'edit'),'project.marketing_tracks':'read'}),
 marketing_chat_admin:preset(grant(['marketing.overview','marketing.chats','marketing.content_studio','marketing.calendar','marketing.leads','marketing.comments','marketing.engagement','marketing.reports'],'edit')),
 marketing_outsource:preset({...grant(['marketing.content_studio','marketing.calendar','marketing.assets','marketing.tasks'],'edit'),'marketing.projects':'read','marketing.team':'read'}),
 marketing_internal:preset({'marketing.ugc':'edit',...grant(['marketing.overview','marketing.projects','marketing.exhibitions','marketing.content_studio','marketing.calendar','marketing.join_tour','marketing.ideation','marketing.tasks','marketing.team','marketing.operation_log','marketing.leads','marketing.competition','marketing.assets'],'edit'),'project.marketing_tracks':'read'}),
 sales_head:preset({'website.bookings':'edit','marketing.ugc':'edit',...grant(['sales.performance','sales.pipeline','sales.itinerary','marketing.leads','marketing.join_tour'],'edit')}),
 sales_staff:preset({'website.bookings':'edit','marketing.ugc':'edit','sales.performance':'read','sales.pipeline':'edit','sales.itinerary':'edit','marketing.leads':'read','marketing.join_tour':'read'}),
 project_head:preset({...grant(projectAll,'edit'),'marketing.calendar':'read','marketing.join_tour':'read'}),
 project_staff:preset({'project.performance':'read','project.operation':'edit','project.reports':'read','project.marketing_tracks':'edit','marketing.calendar':'read'}),
 custom:preset({}),
};

// ---------- synthetic projects shared by roles + modules ----------
const PROJECTS=[
 ['PRJ-PV-001','Preview · Chiang Rai Hill Tribe Homestay','Community Tour','Active'],
 ['PRJ-PV-002','ตัวอย่าง · เที่ยวชุมชนบ้านสมมติ จ.น่าน','Join Tour','Active'],
 ['PRJ-PV-003','Preview · Bangkok Old Town Food Walk','Join Tour','Planning'],
 ['PRJ-PV-004','ตัวอย่าง · แคมเปญสงกรานต์ชุมชน','Campaign','Active'],
 ['PRJ-PV-005','Preview · Corporate CSR Day (Sample Co.)','CSR','On hold'],
 ['PRJ-PV-006','Preview · Andaman Sea Gypsy Village Trip','Join Tour','Active'],
 ['PRJ-PV-007','ตัวอย่าง · เวิร์กช็อปผ้าทอมือ สกลนคร','Community Tour','Completed'],
 ['PRJ-PV-008','Preview · Local Aroi Tasting Series','Campaign','Planning'],
];

// ---------- /api/roles ----------
const ROLE_PLAN=[ // index-aligned with PEOPLE
 {role:'owner',status:'Active'},
 {role:'sales_head',status:'Active'},
 {role:'marketing_internal',status:'Active'},
 {role:'marketing_outsource',status:'Active'},
 {role:'project_staff',status:'Active'},
 {role:'sales_staff',status:'Active'},
 {role:'project_head',status:'Active',projectOwners:['PRJ-PV-001']},
 {role:'custom',status:'Active',overrides:{'finance.budgets':'edit','finance.expenses':'edit','finance.invoices':'edit','sales.performance':'read','project.reports':'read','executive.dashboard':'read'}},
 {role:'marketing_head',status:'Active'},
 {role:'custom',status:'Invited',scope:['PRJ-PV-002','PRJ-PV-006'],overrides:{'marketing.projects':'edit'}},
 {role:null,status:'Inactive'},
 {role:'admin',status:'Active'},
];
const teamId=index=>'TM-PV-'+pad(index+1).padStart(3,'0');
function members(){
 return PEOPLE.map((person,index)=>{
  const plan=ROLE_PLAN[index]||{role:null,status:'Active'},granted=!!plan.role;
  let permissions=granted?{...ROLE_PERMISSIONS[plan.role],...known(plan.overrides||{})}:all('none');
  if(plan.scope)permissions=Object.fromEntries(PAGE_KEYS.map(key=>[key,key==='marketing.projects'?permissions[key]:'none']));
  const member={id:granted?index+1:null,email:person.email,role:plan.role||'custom',permissions,addedBy:granted&&index?ME.email:'',createdAt:granted?iso(-200+index*9,10,15):'',name:person.name,teamId:teamId(index),teamStatus:plan.status,accessGranted:granted};
  if(granted){member.projectOwners=plan.projectOwners||[];member.directProjects=index===4?['PRJ-PV-004']:[];member.projectIds=plan.scope||null;}
  return member;
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
function headPolicies(){
 return PEOPLE.map((person,index)=>{
  const plan=ROLE_PLAN[index]||{},role=plan.role||'custom',granted=!!plan.role,head=['owner','admin','marketing_head','sales_head','project_head'].includes(role);
  const departments=role==='marketing_head'?['marketing']:role==='sales_head'?['sales']:role==='project_head'?['projects']:role==='owner'?['executive','marketing']:[];
  return {email:person.email,name:person.name,revision:departments.length?2:0,departments,effective:departments.length>0,eligible:granted&&head,reason:!granted?'Sign-in is not enabled for this person.':!head?'Only department heads and admins can accept new work.':departments.length?'':'No department acceptance authority is saved yet.',role};
 });
}

// ---------- generic sheet tables for /api/marketing-operations ----------
/** columns: [name, opts?]; first column is the permanent ID. rows: arrays of strings in column order. */
function table(sheet,columns,rows){
 const headers=columns.map(([name])=>name);
 const fields=columns.map(([name,opts={}],index)=>({column:index+1,name,editable:index!==0&&!opts.derived&&!opts.formulaControlled,...(index===0?{id:true}:{}),type:opts.options?'dropdown':opts.date?'date':'text',...opts.options?{options:opts.options}:{},...opts.multiple?{multiple:true}:{},...opts.derived?{derived:true}:{},...opts.formulaControlled?{formulaControlled:true}:{}}));
 return {sheet,schema:{headers,fields},headers,rows:rows.map((values,index)=>({row:index+2,id:String(values[0]||''),values:values.map(value=>String(value??''))}))};
}
function page(source,params,filter){
 const q=(params.get('q')||'').trim().toLowerCase(),offset=Math.max(0,Number(params.get('offset'))||0),limit=Math.min(100,Math.max(1,Number(params.get('limit'))||25));
 const matching=source.rows.filter(row=>(!filter||filter(row))&&(!q||row.values.join(' ').toLowerCase().includes(q)));
 return {ok:true,apiVersion:'marketing-operations-v3',sheet:source.sheet,headers:source.headers,schema:source.schema,rows:matching.slice(offset,offset+limit),total:matching.length,offset,limit,lastRow:source.rows.length+1};
}
const DEPARTMENT_LABEL={marketing:'Marketing',sales:'Sales',operations:'Operations',projects:'Project Team',finance:'Finance',central:'Central Team'};
const names=PEOPLE.map(person=>person.name);
const THAI_NICK=['มะลิ','สมชาย','นิรันดร์','พลอย','กฤต','อนงค์','ตะวัน','ดาว','พิม','เล็ก','ฟ้า','ชัย'];

function buildTables(){
 const teamDirectory=table('Team Directory',[
  ['Team ID'],['Name'],['Nickname'],['Email'],['Department',{options:Object.values(DEPARTMENT_LABEL)}],['Position'],['Status',{options:['Active','Invited','On leave','Inactive']}],['Employment Type',{options:['Full-time','Part-time','Outsource','Intern']}],['Phone'],['LINE ID'],['Start Date',{date:true}],['Skills',{options:['Content','Design','Video','Sales','Community','Finance','Operations','Translation'],multiple:true}],['Reports To'],['Note'],
 ],PEOPLE.map((person,index)=>[teamId(index),person.name,pick(THAI_NICK,index),person.email,DEPARTMENT_LABEL[person.department]||person.department,person.title,(ROLE_PLAN[index]||{}).status||'Active',index===3?'Outsource':index===10?'Intern':'Full-time','08-0000-'+pad(index)+pad(index+11),'preview.'+person.email.split('.')[0],day(-900+index*61),pick(['Content, Video','Sales','Design','Community, Operations','Finance','Content, Translation'],index),index?pick([ME.name,names[1],names[6]],index):'',index===10?'ตัวอย่างข้อมูล · พักงานชั่วคราว (synthetic)':index===11?'Sample note with a deliberately long line to check wrapping and truncation in the table cell.':'']));
 const period=day(0).slice(0,7);
 const teamPerformance=table('Team Performance',[
  ['Record ID'],['Period'],['Name'],['Department',{options:Object.values(DEPARTMENT_LABEL)}],['Tasks Assigned'],['Tasks Completed'],['On-time Rate',{formulaControlled:true}],['Workload',{options:['Light','Balanced','Heavy','Overloaded']}],['Quality Score'],['Reviewer'],['Review Date',{date:true}],['Remark'],
 ],PEOPLE.flatMap((person,index)=>index===10?[]:[0,1].map(back=>{const assigned=8+((index*5+back*3)%14),done=Math.max(0,assigned-((index+back)%4));const month=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5))-1-back,1));return ['TP-PV-'+pad(index+1)+'-'+(back+1),month.getUTCFullYear()+'-'+pad(month.getUTCMonth()+1),person.name,DEPARTMENT_LABEL[person.department]||person.department,assigned,done,Math.round(done/assigned*100)+'%',pick(['Balanced','Heavy','Light','Balanced','Overloaded'],index+back),(3.4+((index*7+back)%16)/10).toFixed(1),index?ME.name:names[11],day(-3-back*30),pick(['','ส่งงานตรงเวลา (ตัวอย่าง)','Needs support on video edits (sample)','','งานคุณภาพดี — synthetic remark'],index+back)];})));
 const project=table('Project',[
  ['Project ID'],['Project Name'],['Project Type',{options:['Community Tour','Join Tour','Campaign','CSR']}],['Status',{options:['Planning','Active','On hold','Completed']}],['Owner'],['Start Date',{date:true}],['End Date',{date:true}],['Budget (THB)'],['Province'],['Objective'],['Remark'],
 ],PROJECTS.map(([id,name,type,status],index)=>[id,name,type,status,pick(names,index+2),day(-40+index*9),day(20+index*12),(60000+index*35000).toLocaleString('en-US'),pick(['Chiang Rai','น่าน','Bangkok','ขอนแก่น','Phuket','Krabi','สกลนคร','Chiang Mai'],index),pick(['Grow direct bookings (sample objective)','เพิ่มการรับรู้ชุมชน (ตัวอย่าง)','Fill 80% of seats two weeks before departure'],index),index%3?'':'Synthetic preview record']));
 const exhibition=table('Exhibition',[
  ['Exhibition ID'],['Event / Exhibition Name'],['Status',{options:['Planning','Confirmed','On site','Wrapped up']}],['Venue'],['Start Date',{date:true}],['End Date',{date:true}],['Booth No.'],['Lead'],['Budget (THB)'],['Leads Collected'],['Remark'],
 ],['Preview Travel Fair 2027','งานไทยเที่ยวไทย (ตัวอย่าง)','Sample Responsible Tourism Expo','Preview Community Market Weekend','มหกรรมท่องเที่ยวชุมชน (ตัวอย่าง)','Sample B2B Travel Mart'].map((name,index)=>['EXH-PV-'+pad(index+1),name,pick(['Planning','Confirmed','On site','Wrapped up'],index),pick(['Sample Hall A, Bangkok','ศูนย์ประชุมตัวอย่าง','Preview Convention Centre'],index),day(10+index*21),day(13+index*21),pick(['A12','B07','C21','—'],index),pick(names,index+1),(45000+index*20000).toLocaleString('en-US'),index%4===3?String(40+index*7):'',index===1?'รอยืนยันขนาดบูธ (ตัวอย่าง)':'']));
 const assetRows=['Hill village sunrise','ตลาดเช้าชุมชน','Weaving workshop close-up','Longtail boat at pier','อาหารพื้นบ้าน 5 จาน','Homestay host portrait','Rice terrace drone clip','เด็ก ๆ กับงานหัตถกรรม'].map((name,index)=>({row:index+2,assetId:'AST-PV-'+pad(index+1),values:['TRUE'===pick(['TRUE','FALSE'],index)?'✓':'',day(-60+index*6),'AST-PV-'+pad(index+1),pick(['North','Northeast','Central','South'],index),pick(['Chiang Rai','สกลนคร','Bangkok','Krabi'],index),'Preview Village '+(index+1),pick(['Photo','Video','Photo','Graphic'],index),pick(['Landscape','Food','Craft','Portrait'],index),name,'https://example.test/assets/'+(index+1),'',pick(['community, nature','food, อาหาร','craft, ผ้าทอ','people'],index),pick(names,index+3)+' (sample)',index%3?'':'ตัวอย่างเท่านั้น','Synthetic asset used for the layout preview.']}));
 const ASSET_HEADERS=['Check','Date Created','Asset ID','Region','Province','Village','Asset Type','Asset Style + Activity / Subject','Asset Name','Asset Link','Preview / Thumbnail','Tags','Credit','Remark','About'];
 const asset={sheet:'Asset',headers:ASSET_HEADERS,schema:{headers:ASSET_HEADERS,fields:ASSET_HEADERS.map((name,index)=>({column:index+1,name,editable:name!=='Asset ID',id:name==='Asset ID',type:/date/i.test(name)?'date':'text'}))},rows:assetRows.map(asset=>({row:asset.row,id:asset.assetId,values:asset.values}))};
 const ideas=table('Ideas',[
  ['Idea ID'],['Idea'],['Format',{options:['Reel','Carousel','Article','Live','Story']}],['Status',{options:['New','Reviewing','Approved','Parked']}],['Priority',{options:['High','Medium','Low']}],['Proposed By'],['Date Added',{date:true}],['Project'],['Note'],
 ],['One day as a homestay host','เล่าเรื่องผ้าทอผ่านคนสามรุ่น','Five dishes you only find in this village','Behind the scenes: planning a join tour','ถาม-ตอบกับไกด์ชุมชน','Before/after of a community trail clean-up','Seasonal calendar: where to go each month','แผนที่ของกินรอบชุมชน'].map((idea,index)=>['IDEA-PV-'+pad(index+1),idea,pick(['Reel','Carousel','Article','Live','Story'],index),pick(['New','Reviewing','Approved','Parked'],index),pick(['High','Medium','Low'],index),pick(names,index+2),day(-25+index*3),pick(PROJECTS,index)[0],index%2?'':'Synthetic idea for preview']));
 const taskTopics=['Write caption','ตัดต่อคลิป','Design carousel','Confirm supplier','อัปเดตราคา','Shoot b-roll','Reply to comments','ทำสรุปรายงาน'];
 const tracker=table('Tracker',[
  ['Task ID'],['Task'],['Assignee'],['Status',{options:['To do','In progress','Wait for approve','Done','Blocked']}],['Priority',{options:['Urgent','High','Normal','Low']}],['Due Date',{date:true}],['Project'],['Stage',{options:['Brief','Draft','Review','Publish']}],['Linked Content'],['Note'],
 ],Array.from({length:32},(_,index)=>['TSK-PV-'+String(index+1).padStart(3,'0'),pick(taskTopics,index)+' · '+pick(PROJECTS,index)[1].replace(/^(Preview|ตัวอย่าง) · /,''),pick(names,index),pick(['To do','In progress','Wait for approve','Done','Blocked'],index),pick(['Normal','High','Urgent','Low'],index),day(-6+index),pick(PROJECTS,index)[0],pick(['Brief','Draft','Review','Publish'],index),index%3?'':'CNT-PV-'+pad(index+1),index%5?'':'ตัวอย่างหมายเหตุ (synthetic)']));
 const operationLog=table('Operation Log',[
  ['Log ID'],['Date',{date:true}],['Issue'],['Category',{options:['Supplier','Transport','Customer','Payment','Content','Other']}],['Severity',{options:['Low','Medium','High']}],['Status',{options:['Open','In progress','Resolved']}],['Owner'],['Corrective Action'],['Resolved Date',{date:true}],['Remarks'],
 ],['Van arrived 40 minutes late (sample)','โฮมสเตย์แจ้งห้องไม่พอ (ตัวอย่าง)','Wrong price in a scheduled post','Customer dietary note missed','ยอดโอนไม่ตรงใบแจ้งหนี้ (ตัวอย่าง)','Guide double-booked on the same day','Rain plan not shared with the group'].map((issue,index)=>['LOG-PV-'+pad(index+1),day(-20+index*3),issue,pick(['Transport','Supplier','Content','Customer','Payment','Supplier','Other'],index),pick(['Medium','High','Low'],index),pick(['Open','In progress','Resolved'],index),pick(names,index+4),pick(['Add a 30-minute buffer to pickups','ยืนยันจำนวนห้องล่วงหน้า 7 วัน','Second reviewer before scheduling',''],index),index%3===2?day(-18+index*3):'',index%2?'':'Synthetic incident']));
 const leads=table('Leads',[
  ['Lead ID'],['Contact Name'],['Company'],['Channel',{options:['Facebook','LINE','Website','Exhibition','Referral']}],['Status',{options:['New','Contacted','Qualified','Proposal sent','Won','Lost']}],['Owner'],['Interest'],['Pax'],['Follow-up Date',{date:true}],['Campaign'],['Note'],
 ],['Sample Contact A','คุณตัวอย่าง บี','Sample Contact C','คุณสมมติ ดี','Sample Contact E','Sample Contact F','คุณทดสอบ จี','Sample Contact H','Sample Contact I'].map((contact,index)=>['LEAD-PV-'+pad(index+1),contact,pick(['Sample Co., Ltd.','บริษัท ตัวอย่าง จำกัด','Placeholder School','—','Demo Foundation'],index),pick(['Facebook','LINE','Website','Exhibition','Referral'],index),pick(['New','Contacted','Qualified','Proposal sent','Won','Lost'],index),pick([names[1],names[5],names[10]],index),pick(PROJECTS,index)[1].replace(/^(Preview|ตัวอย่าง) · /,''),String(2+index*3),day(index-2),pick(PROJECTS,index+3)[0],index%4?'':'ลูกค้าตัวอย่าง — synthetic']));
 const competitors=table('Competitors',[
  ['Competitor ID'],['Name'],['Segment',{options:['Community tourism','Day tours','OTA','CSR agency']}],['Website'],['Facebook Followers'],['Strength'],['Weakness'],['Watch Level',{options:['High','Medium','Low']}],['Note'],
 ],['Sample Rival Tours','ตัวอย่าง ท่องเที่ยวชุมชน','Placeholder Trips','Demo Village Experiences','Mock CSR Partners','สมมติ ทราเวล'].map((name,index)=>['CMP-PV-'+pad(index+1),name,pick(['Community tourism','Day tours','OTA','CSR agency'],index),'https://example.test/rival-'+(index+1),(12000+index*8400).toLocaleString('en-US'),pick(['Strong video content','ราคาถูก','Wide inventory','Corporate network'],index),pick(['Few community partners','Slow replies','ไม่มีไกด์ท้องถิ่น','Generic itineraries'],index),pick(['High','Medium','Low'],index),'Synthetic competitor']));
 const competitorActivity=table('Competitor Activity',[
  ['Activity ID'],['Date',{date:true}],['Competitor'],['Channel',{options:['Facebook','Instagram','TikTok','Website','Event']}],['Activity'],['Link'],['Impact',{options:['High','Medium','Low']}],['Recorded By'],['Note'],
 ],['Launched a weekend join-tour promo','เปิดตัวแพ็กเกจใหม่ (ตัวอย่าง)','Posted a viral Reel about street food','Booth at a sample travel fair','ลดราคา 20% ช่วงวันหยุดยาว (ตัวอย่าง)','Announced a CSR partnership','Started TikTok live selling'].map((activity,index)=>['ACT-PV-'+pad(index+1),day(-14+index*2),pick(['Sample Rival Tours','ตัวอย่าง ท่องเที่ยวชุมชน','Placeholder Trips','Demo Village Experiences'],index),pick(['Facebook','Instagram','TikTok','Event','Website'],index),activity,'https://example.test/activity/'+(index+1),pick(['Medium','High','Low'],index),pick(names,index+2),'']));
 return {
  team:{'Team Directory':teamDirectory},
  projects:{Project:project},exhibitions:{Exhibition:exhibition},joinTours:{Project:project},assets:{Asset:asset},ideas:{Ideas:ideas},tasks:{Tracker:tracker},
  operationLog:{'Operation Log':operationLog},leads:{Leads:leads},competition:{Competitors:competitors,'Competitor Activity':competitorActivity},
 };
}
function marketingOperations(params){
 const moduleName=params.get('module')||'',tables=buildTables(),sheets=Object.prototype.hasOwnProperty.call(tables,moduleName)?tables[moduleName]:null;
 if(!sheets)return undefined; // overview / calendar / unknown belong to other fixtures (or the harness 404)
 const sheet=params.get('sheet')||Object.keys(sheets)[0],source=sheets[sheet];
 if(!source)return {__status:502,body:{error:'Sheet is not assigned to this module'}};
 if(moduleName==='assets'){const result=page(source,new URLSearchParams({q:params.get('q')||'',limit:'100'}));return {ok:true,sheet:'Asset',rows:result.rows,total:result.rows.length,offset:0,limit:result.rows.length||25,schema:source.schema,apiVersion:'asset-v2'};}
 if(moduleName==='joinTours'){const column=source.headers.indexOf('Project Type');return page(source,params,row=>row.values[column]==='Join Tour');}
 return page(source,params);
}

// ---------- /api/tracked-links ----------
const BASE_URL='https://go.example.test';
function trackedLinks(){
 const plan=[
  ['project','PRJ-PV-001',PROJECTS[0][1],'Facebook · launch post',412,301,-1,true],
  ['project','PRJ-PV-001',PROJECTS[0][1],'LINE OA · rich menu',188,160,-2,true],
  ['project','PRJ-PV-001',PROJECTS[0][1],'โปสเตอร์ QR หน้างาน',64,60,-9,false],
  ['join-tour','PRJ-PV-002',PROJECTS[1][1],'Instagram bio',530,402,0,true],
  ['join-tour','PRJ-PV-002',PROJECTS[1][1],'TikTok · คลิปรีวิว',1284,977,0,true],
  ['exhibition','EXH-PV-01','Preview Travel Fair 2027','Booth QR · brochure',97,91,-4,true],
  ['content','CNT-PV-07','Five dishes you only find in this village','Reel caption link',240,198,-3,true],
  ['none',null,null,'Newsletter footer (sample)',35,33,-12,true],
  ['none',null,null,'ลิงก์ทดสอบ · ยังไม่มีคนคลิก',0,0,null,false],
 ];
 return plan.map(([type,id,title,name,total,unique,last,active],index)=>{const slug='pv'+String(1000+index*37).toString(36)+index;return {id:index+1,slug,title:name,destinationUrl:'https://example.test/tours/sample-'+(index+1),trackingUrl:BASE_URL+'/'+slug,utmSource:pick(['facebook','line','qr','instagram','tiktok'],index),utmMedium:pick(['social','chat','print','social','video'],index),utmCampaign:id||'general',utmContent:slug,utmTerm:null,associationType:type,associationId:id,associationTitle:title,plannerRow:null,campaign:id,content:null,channel:pick(['Facebook','LINE','Print','Instagram','TikTok'],index),active,totalClicks:total,uniqueClicks:unique,createdAt:iso(-30+index*2,9,30),lastClicked:last===null?null:iso(last,14,5)};});
}
function linkChoices(){
 const choice=(type,id,row,title)=>({type,id,row,title,campaign:id,channel:'',destination:'https://example.test/tours/'+id.toLowerCase()});
 return [
  ...PROJECTS.map(([id,name,kind],index)=>choice(kind==='Join Tour'?'join-tour':'project',id,index+2,name)),
  choice('exhibition','EXH-PV-01',2,'Preview Travel Fair 2027'),choice('exhibition','EXH-PV-02',3,'งานไทยเที่ยวไทย (ตัวอย่าง)'),
  choice('content','CNT-PV-07',8,'Five dishes you only find in this village'),choice('content','CNT-PV-09',10,'ถาม-ตอบกับไกด์ชุมชน'),
 ];
}
function linkAnalytics(id){
 const link=trackedLinks().find(item=>item.id===id);
 if(!link)return {__status:404,body:{error:'Link not found'}};
 const daily=link.totalClicks?Array.from({length:7},(_,index)=>{const clicks=Math.max(1,Math.round(link.totalClicks/(9+index*2)));return {date:day(-index),clicks,uniqueClicks:Math.max(1,Math.round(clicks*0.8))};}):[];
 const referrers=link.totalClicks?[['facebook.com',0.46],['line.me',0.27],['Direct',0.19],['instagram.com',0.08]].map(([referrer,share])=>({referrer,clicks:Math.round(link.totalClicks*share)})):[];
 return {link,daily,referrers};
}

exports.members=members;exports.PROJECTS=PROJECTS;
// ---------- router ----------
exports.handle=(pathname,searchParams)=>{
 const params=searchParams||new URLSearchParams(),route=pathname.replace(/\/+$/,'');
 if(route==='/api/marketing-operations')return marketingOperations(params);
 if(route==='/api/roles')return {members:members(),projects:PROJECTS.map(([id,name])=>({id,name}))};
 if(route==='/api/roles/department-acceptance')return {policies:headPolicies()};
 if(route==='/api/meta/status')return {configured:true,budget:{usage:null,counts:{},paused:false,until:0,due:false},connection:null};
 if(route==='/api/tracked-links')return params.get('mode')==='associations'?{choices:linkChoices()}:{links:trackedLinks(),baseUrl:BASE_URL,choices:[]};
 const analytics=/^\/api\/tracked-links\/(\d+)$/.exec(route);
 if(analytics)return linkAnalytics(Number(analytics[1]));
 return undefined; // /api/kpi is intentionally not handled here (deep KpiData shape)
};
