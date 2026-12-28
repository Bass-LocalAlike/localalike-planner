// Synthetic data for the Website manager, website bookings/requests, Ideation, UGC and the company workspaces.
// Everything is invented ("Preview …", example.test). GET only; unknown detail reads fall through to the harness 404.
const path=require('path'),os=require('os');
const {ME,PEOPLE,day,iso,pick,pad}=require('./people.cjs');
const fail=(status,error)=>({__status:status,body:{error}});
const PAGE=20;
const paged=(rows,page)=>{const pages=Math.max(1,Math.ceil(rows.length/PAGE)),at=Math.min(Math.max(0,Math.trunc(Number(page))||0),pages-1);return {rows:rows.slice(at*PAGE,at*PAGE+PAGE),page:at};};

// ---- /api/website --------------------------------------------------------------------------------------------
const text=t=>({type:'text',text:t}),heading=t=>({type:'heading',level:2,text:t});
function websiteDocs(){
 const trip=(slug,title,kind,region,place,price,published,revision,order,extra={})=>({id:'trip:'+slug,kind:'trip',revision,updatedBy:pick(PEOPLE,order).email,updatedAt:iso(-order*3-1,10),data:{slug,title,kind,region,place,optionName:'Dates',options:[{label:'25 January 2027',price},{label:'15 February 2027',price:price+300}],priceFrom:price,currency:'THB',description:'## Preview programme\n\nSynthetic itinerary for layout checks only.\n\n- เช้า: เดินชมชุมชนกับไกด์ท้องถิ่น\n- บ่าย: เวิร์กช็อปงานฝีมือ\n- เย็น: อาหารพื้นบ้าน',images:[],bookingUrl:'https://example.test/book/'+slug,booking:'online',perPerson:true,published,order,...extra}});
 const post=(slug,title,date,published,revision,order)=>({id:'post:'+slug,kind:'post',revision,updatedBy:ME.email,updatedAt:iso(-order*5-2,15),data:{slug,title,date,excerpt:'Preview summary — synthetic article used to check list and editor layout.',image:'',sections:[[heading('Preview heading'),text('ย่อหน้าตัวอย่างสำหรับตรวจการจัดวาง This paragraph is synthetic.')]],published,order}});
 const page=(slug,title,published,revision,order)=>({id:'page:'+slug,kind:'page',revision,updatedBy:ME.email,updatedAt:iso(-order*7-4,9),data:{slug,title,group:'main',sections:[[heading(title),text('Preview page body — synthetic.')],[{type:'button',label:'Preview button',href:'/trips'}]],published,order}});
 const settings={id:'settings:main',kind:'settings',revision:3,updatedBy:ME.email,updatedAt:iso(-2,11),data:{tagline:'Preview tagline · synthetic',hero:{title:'เที่ยวดี (ตัวอย่าง)',accent:'ชุมชนยั่งยืน',subtitle:'Preview subtitle — synthetic copy for layout checks.',image:'',imageAlt:'Preview image description'},chips:['Chiang Rai','Nan','Bangkok'],banner:{title:'Preview banner title',text:'Preview banner text — synthetic.',cta:'ปรึกษาทีมงาน'},tiles:[{title:'เดินป่า',sub:'Trekking',image:'',href:'/trips'},{title:'งานคราฟต์',sub:'Craft & Workshop',image:'',href:'/trips'}],stats:[{value:'12+',label:'Preview communities'},{value:'3 ปี',label:'Preview years'}],beyond:[{name:'Preview Goods',tag:'Synthetic tagline',text:'Preview description.',href:'/goods'}],story:{heading:'Preview story',quote:'Preview quote',text:'Preview story text — synthetic.',image:'',imageAlt:''},partners:['Preview Partner A','Preview Partner B'],contact:{email:'hello@example.test',phone:'+66000000000',line:'https://example.test/line',facebook:'https://example.test/facebook',instagram:'https://example.test/instagram',address:'123 Preview Road, Example District, Bangkok 10000'}}};
 return [settings,
  trip('preview-chiang-rai-homestay','Preview · Chiang Rai Hill-Tribe Homestay 2D1N','Join Tour','Chiang Rai','Preview Village A',3900,true,4,0,{minimum:6}),
  trip('preview-nan-old-town','Preview · เดินเมืองเก่าน่าน ชิมอาหารพื้นถิ่น','Join Tour','Nan','Preview Old Town',1800,true,2,1),
  trip('preview-bangkok-canal','Preview · Bangkok Canal Community Half Day','Private Tour','Bangkok','Preview Canal Community',1500,true,0,2,{booking:'link'}),
  trip('preview-andaman-islands','Preview · Andaman Sea Gypsy Village 3D2N — a deliberately long trip title to check truncation','Join Tour','Krabi','Preview Island',8900,false,1,3),
  trip('preview-csr-reforestation','Preview · CSR ปลูกป่าชายเลนกับชุมชน','Corporate','Samut Songkhram','Preview Mangrove',2500,true,0,4,{booking:'enquiry',perPerson:false}),
  post('preview-responsible-travel-guide','Preview · คู่มือเที่ยวชุมชนอย่างรับผิดชอบ',day(-12),true,2,0),
  post('preview-meet-the-weavers','Preview · Meet the weavers of Preview Village',day(-30),true,0,1),
  post('preview-green-season','Preview · Why green season is the best season',day(-3),false,1,2),
  page('about','Preview · About us',true,1,0),
  page('terms','Preview · ข้อกำหนดและเงื่อนไข',true,0,1),
  page('careers','Preview · Careers (draft)',false,1,2),
 ];
}
const isPublished=doc=>doc.kind==='settings'||!!doc.data.published;
const summary=doc=>({id:doc.id,kind:doc.kind,revision:doc.revision,updatedAt:doc.updatedAt,title:doc.kind==='settings'?'Home page, contact details':doc.data.title,slug:doc.data.slug||'',published:isPublished(doc),tripKind:doc.kind==='trip'?doc.data.kind:'',region:doc.kind==='trip'?doc.data.region:'',date:doc.kind==='post'?doc.data.date:''});
function website(params){
 const docs=websiteDocs(),id=params.get('id');
 if(id){const doc=docs.find(d=>d.id===id);return doc?{doc}:fail(404,'This item no longer exists. Reload the list.');}
 const kind=params.get('kind')||'',q=(params.get('q')||'').toLowerCase(),source=params.get('source')||'',status=params.get('status')||'';
 const all=docs.map(summary);
 const rows=all.filter(d=>(!kind||d.kind===kind)&&(!q||(d.title+' '+d.slug).toLowerCase().includes(q))&&(!source||(source==='Planner'?d.revision>0:d.revision===0))&&(status==='Published'?d.published:status==='Hidden'?!d.published:true));
 const view=paged(rows,params.get('page'));
 return {items:view.rows,total:rows.length,page:view.page,all:all.length,published:all.filter(d=>d.published).length,counts:{settings:1,trip:all.filter(d=>d.kind==='trip').length,post:all.filter(d=>d.kind==='post').length,page:all.filter(d=>d.kind==='page').length},canEdit:true,canBookings:true,canRequests:true};
}

// ---- /api/website/orders, /payments, /requests ---------------------------------------------------------------
function orders(){
 const make=(i,offset,payment,handling,slug,title,travel,quantity,unit,person,extra={})=>{const d=day(offset).replace(/-/g,'').slice(2);return {id:'LA-'+d+'-'+('0000000'+(i*7919+4099).toString(16).toUpperCase()).slice(-8),createdAt:iso(offset,9+i,15),updatedAt:iso(offset,10+i,5),payment,handling,tripSlug:slug,tripTitle:title,optionLabel:'25 January 2027',travelDate:travel,quantity,unitAmount:unit*100,amount:unit*quantity*100,currency:'thb',customerName:'Preview Guest '+person,customerEmail:'guest.'+person.toLowerCase()+'@example.test',customerPhone:'+66 00 000 00'+pad(i),customerNote:'',stripeSession:payment==='paid'?'cs_test_preview'+i:'',stripePaymentIntent:payment==='paid'?'pi_preview_'+i:'',paidAt:payment==='paid'||payment==='review'?iso(offset,9+i,20):'',staffNote:'',handledBy:'',revision:1,...extra};};
 return [
  make(1,0,'paid','new','preview-chiang-rai-homestay','Preview · Chiang Rai Hill-Tribe Homestay 2D1N',day(37),2,3900,'Alpha',{customerNote:'แพ้อาหารทะเล 1 ท่าน (synthetic note)'}),
  make(2,-1,'paid','contacted','preview-nan-old-town','Preview · เดินเมืองเก่าน่าน ชิมอาหารพื้นถิ่น',day(21),4,1800,'Bravo',{staffNote:'Called, waiting for pickup point.',handledBy:PEOPLE[5].email,revision:2}),
  make(3,-2,'review','new','preview-chiang-rai-homestay','Preview · Chiang Rai Hill-Tribe Homestay 2D1N',day(37),1,3900,'Charlie'),
  make(4,-3,'paid','confirmed','preview-bangkok-canal','Preview · Bangkok Canal Community Half Day',day(9),6,1500,'Delta',{booking:'PV-BK-0042',handledBy:PEOPLE[1].email,revision:3}),
  make(5,-4,'pending','new','preview-nan-old-town','Preview · เดินเมืองเก่าน่าน ชิมอาหารพื้นถิ่น',day(58),2,2100,'Echo'),
  make(6,-6,'expired','new','preview-andaman-islands','Preview · Andaman Sea Gypsy Village 3D2N',day(70),3,8900,'Foxtrot'),
  make(7,-9,'paid','cancelled','corporate','Preview · Corporate CSR day (custom)',day(15),20,2500,'Golf',{optionLabel:'Custom group',staffNote:'Cancelled by customer (synthetic).',handledBy:ME.email,revision:2}),
  make(8,-12,'failed','new','preview-bangkok-canal','Preview · Bangkok Canal Community Half Day',day(30),2,1500,'Hotel'),
 ];
}
function websiteOrders(params){
 const all=orders(),id=params.get('order');
 if(id){const order=all.find(o=>o.id===id);return order?{order}:fail(404,'This booking was not found.');}
 const filter=params.get('filter')||'all',q=(params.get('q')||'').toLowerCase();
 const rows=all.filter(o=>(filter==='open'?['paid','review'].includes(o.payment)&&['new','contacted'].includes(o.handling):filter==='paid'?o.payment==='paid':true)&&(!q||[o.id,o.tripTitle,o.travelDate,o.customerName,o.customerEmail].join(' ').toLowerCase().includes(q)));
 const view=paged(rows,params.get('page'));
 return {orders:view.rows,total:rows.length,page:view.page,canLink:true,canEdit:true,paymentsReady:true,payments:paymentStatus()};
}
const setStatus=(mode,ready)=>({secretKey:ready?mode:'missing',webhookSecret:ready?'set':'missing',publishableKey:ready&&mode==='test'?'set':'missing',ready,stored:{secretKey:ready,webhookSecret:ready,publishableKey:ready&&mode==='test'}});
const paymentStatus=()=>({secretKey:'test',webhookSecret:'set',ready:true,stored:{secretKey:true,webhookSecret:true},mode:'test',sets:{test:setStatus('test',true),live:setStatus('live',false)}});
function websitePayments(params){
 const view=params.get('view'),all=orders(),paid=all.filter(o=>o.payment==='paid'),at=(offset,hour)=>iso(offset,hour,0);
 if(!view)return {methods:['card','promptpay']};
 if(view==='settings')return {payments:paymentStatus(),manage:true,trips:[['preview-chiang-rai-homestay','Preview · Chiang Rai Hill-Tribe Homestay 2D1N',true,false],['preview-nan-old-town','Preview · Nan Old Town Walk and Local Food Tasting With a Community Guide',true,false],['preview-bangkok-canal','Preview · Bangkok Canal Community Half Day',false,false],['preview-andaman-islands','Preview · Andaman Sea Gypsy Village 3D2N',true,true]].map(([slug,title,on,group])=>({slug,title,on,group}))};
 if(view==='payment')return {test:true,payment:{method:'Visa ending 4242 TH',amount:780000,fee:29211,net:750789,currency:'thb',refunded:0,status:'succeeded',paid:at(0,10),available:at(3,7),receipt:''}};
 const orderMap={},moves=paid.map((o,i)=>{const pi='pi_preview_'+i;orderMap[pi]={id:o.id,customer:o.customerName,trip:o.tripTitle};const fee=Math.round(o.amount*0.0375+1000);return {id:'txn_preview'+i,kind:i%2?'payment':'charge',amount:o.amount,fee,net:o.amount-fee,currency:'thb',created:o.paidAt,available:at(3-i*2,7),description:'',paymentIntent:pi,status:i?'available':'pending'};});
 moves.splice(2,0,{id:'txn_previewpo',kind:'payout',amount:-1250000,fee:0,net:-1250000,currency:'thb',created:at(-2,8),available:at(-2,8),description:'STRIPE PAYOUT',paymentIntent:'',status:'available'},{id:'txn_previewold',kind:'charge',amount:450000,fee:17875,net:432125,currency:'thb',created:at(-3,14),available:at(0,7),description:'Order 99812 (earlier website)',paymentIntent:'pi_old_site',status:'available'});
 const payouts=[{id:'po_preview1',amount:1250000,currency:'thb',status:'in_transit',created:at(-2,8),arrival:at(0,0),automatic:false,bank:'Preview Bank, ending 0000',failure:''},{id:'po_preview2',amount:2380000,currency:'thb',status:'paid',created:at(-9,8),arrival:at(-7,0),automatic:true,bank:'Preview Bank, ending 0000',failure:''}];
 if(view==='payout')return {payout:payouts.find(p=>p.id===params.get('id'))||payouts[0],more:false,moves:params.get('id')==='po_preview2'?moves.filter(m=>m.kind!=='payout').slice(0,3):[],orders:orderMap};
 if(view==='moves')return {moves:[],more:false,orders:{}};
 return {set:params.get('set')==='live'?'live':'test',manage:true,balance:{available:[{amount:1876540,currency:'thb'}],pending:[{amount:750789,currency:'thb'}]},payouts,moves,more:false,orders:orderMap,ordered:{po_preview1:{by:ME.email,at:at(-2,8)}}};
}
function websiteRequests(params){
 const lead=(i,offset,kind,slug,travel,guests,minimum,title,person,extra={})=>({id:'PV-REQ-'+pad(i),kind,slug,day:travel,guests,minimum,name:'Preview Lead '+person,email:'lead.'+person.toLowerCase()+'@example.test',phone:'+66 00 000 01'+pad(i),note:'Synthetic request note — สนใจกิจกรรมชุมชนและอาหารพื้นบ้าน',title,body:'',images:'[]',amount:0,share:'',confirmed:0,revision:1,booking:'',order_id:'',created:Date.now()+offset*864e5,people:guests,has_pdf:0,...extra});
 const all=[
  lead(1,0,'private','private',day(40),8,1,'Preview · Private family trip, Chiang Rai','India'),
  lead(2,-1,'interest','preview-chiang-rai-homestay',day(37),2,6,'Preview · Chiang Rai Hill-Tribe Homestay 2D1N','Juliet',{people:5}),
  lead(3,-1,'corporate','corporate',day(55),35,1,'Preview · ทริป CSR บริษัทตัวอย่าง 35 ท่าน','Kilo'),
  lead(4,-3,'private','private',day(28),4,1,'Preview · Honeymoon in Nan','Lima',{booking:'PV-BK-0051',body:'Day 1 · Arrival and old-town walk\nDay 2 · Weaving workshop',amount:1860000,share:'pvshare0004',revision:4}),
  lead(5,-5,'corporate','corporate',day(20),18,1,'Preview · Team building, Bangkok canal','Mike',{booking:'PV-BK-0047',body:'Half-day canal programme (synthetic).',amount:2700000,share:'pvshare0005',confirmed:1,order_id:orders()[3].id,revision:6}),
  lead(6,-8,'interest','preview-nan-old-town',day(21),3,4,'Preview · เดินเมืองเก่าน่าน ชิมอาหารพื้นถิ่น','November',{booking:'PV-BK-0039',people:7,revision:2}),
 ];
 const view=paged(all,params.get('page'));
 return {items:view.rows,page:view.page,total:all.length,fresh:all.filter(l=>!l.booking).length,library:[],edit:true};
}

// ---- /api/ideas ----------------------------------------------------------------------------------------------
function ideas(params){
 const names=PEOPLE.map(p=>p.name);
 const columns=[['Idea ID',{editable:false}],['Idea Title'],['Description'],['Board ID'],['Idea Group'],['Evaluation Status',{options:['New','Shortlisted','Approved','Planned','Rejected']}],['Priority',{options:['High','Medium','Low']}],['Assigned To',{options:names}],['Suggested By'],['Platform',{multiple:true,options:['Facebook','Instagram','TikTok','LINE OA','Website']}],['Content Type',{options:['Reel','Carousel','Photo Album','Article','Story']}],['Campaign ID'],['Planned Publish Date',{type:'date'}],['Reference Link'],['Remarks'],['Content ID',{editable:false}],['Created Date',{editable:false}],['Updated At',{editable:false}],['Archived At',{editable:false}]];
 const headers=columns.map(c=>c[0]),fields=columns.map(([name,extra],i)=>({name,column:i+1,editable:true,...extra}));
 const group=(id,name,color,x,y)=>({id,name,color,x,y,width:520,height:420});
 const boards=[
  {id:'PVBRD0001',name:'Preview · Q1 Content Ideas',description:'Synthetic brainstorming board for the preview harness.',owner:ME.email,version:3,groups:[group('g-story','Community stories','#fff0aa',60,60),group('g-food','อาหารท้องถิ่น','#dcefcf',620,60),group('g-promo','Promotions','#d9e8ff',1180,60)]},
  {id:'PVBRD0002',name:'Preview · Persona: Weekend Explorer',description:'ไอเดียสำหรับกลุ่มนักเดินทางสุดสัปดาห์ (ตัวอย่าง)',owner:PEOPLE[2].email,version:1,groups:[group('g-pain','Pain points','#f9dfec',60,60),group('g-hook','Hooks','#e7defa',620,60)]},
 ];
 const idea=(i,title,description,board,groupName,status,priority,owner,by,platform,type,extra={})=>{const record={'Idea ID':'PV-IDEA-'+pad(i),'Idea Title':title,Description:description,'Board ID':board,'Idea Group':groupName,'Evaluation Status':status,Priority:priority,'Assigned To':owner===null?'':pick(PEOPLE,owner).name,'Suggested By':pick(PEOPLE,by).name,Platform:platform,'Content Type':type,'Created Date':day(-20+i),'Updated At':iso(-10+i,14),...extra};return {id:record['Idea ID'],row:i+1,values:headers.map(h=>record[h]||''),updatedAt:record['Updated At']};};
 const rows=[
  idea(1,'Preview · A day with a hill-tribe host','Follow one host from sunrise to dinner. Synthetic idea.','PVBRD0001','Community stories','Approved','High',2,0,'Instagram, Facebook','Reel',{'Planned Publish Date':day(8)}),
  idea(2,'Preview · ผ้าทอ 1 ผืน ใช้เวลากี่วัน','เล่าเบื้องหลังงานทอผ้าแบบสั้น ๆ','PVBRD0001','Community stories','Shortlisted','Medium',3,2,'TikTok','Reel'),
  idea(3,'Preview · 5 เมนูพื้นบ้านที่ต้องลอง','Carousel of five dishes with the cooks who make them.','PVBRD0001','อาหารท้องถิ่น','New','Medium',null,8,'Facebook','Carousel'),
  idea(4,'Preview · Street food walk map','Printable map teaser — synthetic.','PVBRD0001','อาหารท้องถิ่น','Planned','Low',8,0,'Website','Article',{'Content ID':'PV-C008','Planned Publish Date':day(6)}),
  idea(5,'Preview · Early-bird join tour countdown','Three-post countdown before booking closes.','PVBRD0001','Promotions','New','High',0,1,'Facebook, LINE OA','Photo Album'),
  idea(6,'Preview · “No time to plan” pain point','Weekend explorers want ready-made 2-day plans.','PVBRD0002','Pain points','Shortlisted','Medium',2,2,'Instagram','Story'),
  idea(7,'Preview · Friday 6pm departure hook','เลิกงานแล้วไปเลย — hook line test.','PVBRD0002','Hooks','New','Low',null,3,'TikTok','Reel'),
  idea(8,'Preview · Unassigned: guest review series','Not on any board yet.','','','New','Medium',null,5,'Facebook','Photo Album'),
  idea(9,'Preview · Archived: rainy season giveaway','Kept for reference only.','PVBRD0001','Promotions','Rejected','Low',0,0,'Facebook','Photo Album',{'Archived At':iso(-15,10)}),
  // Marketing team board ideas (shared copies and ideas made on the team board). Synthetic.
  idea(10,'Preview · Weaving village behind the scenes','Shared from a private board. Short reel with the weavers.','PVTEAM001','Community stories','Shortlisted','High',2,3,'Instagram, TikTok','Reel'),
  idea(11,'Preview · Weekend food trail carousel','Five stops, one map, one booking link.','PVTEAM001','อาหารท้องถิ่น','New','Medium',null,5,'Facebook','Carousel'),
  idea(12,'Preview · Songkran water-free activities','Community-friendly ways to celebrate.','PVTEAM001','Promotions','Approved','High',0,2,'Facebook, LINE OA','Photo Album'),
  idea(13,'Preview · Host Q&A live','Monthly live with one community host.','PVTEAM001','Community stories','Planned','Medium',3,8,'Facebook','Reel',{'Content ID':'PV-C011'}),
  idea(14,'Preview · Corporate volunteering case study','Not a fit this quarter.','PVTEAM001','Promotions','Rejected','Low',null,1,'Website','Article'),
 ];
 const teamBoard={id:'PVTEAM001',name:'Preview · Marketing team ideas',description:'Shared Marketing board (synthetic).',owner:'team:marketing',version:1,team:true,groups:boards[0].groups};
 const teamRows=rows.filter(r=>r.values[3]==='PVTEAM001');
 const ids=(()=>{try{return require('./marketing-direction.cjs').ids();}catch{return null;}})();
 const teamExtras={votes:{'PV-IDEA-10':4,'PV-IDEA-11':1,'PV-IDEA-12':3,'PV-IDEA-13':2},mine:['PV-IDEA-10'],plans:ids?{'PV-IDEA-10':{directionId:ids.dir,pillars:[ids.pil[1]],audiences:[ids.aud[0]]},'PV-IDEA-12':{directionId:ids.dir,pillars:[ids.pil[3]],audiences:[ids.aud[1]]},'PV-IDEA-13':{directionId:'',pillars:[ids.pil[1]],audiences:[]}}:{},shared:{'PV-IDEA-10':iso(-3,10)}};
 if(params.get('view')==='marketing')return {boards:[{...teamBoard,favorite:false,archived:false,folder:'',cover:'',ideas:teamRows.length,edited:iso(-1,9),created:iso(-20,9)}],data:{headers,schema:{headers,fields},rows:teamRows,total:teamRows.length,nextOffset:null},team:teamExtras,canEdit:true};
 // Boards are private: the signed-in preview person only ever sees their own. PVBRD0002 belongs to someone else.
 const mine=boards.filter(b=>b.owner===ME.email),col=name=>headers.indexOf(name),user={email:ME.email,name:ME.name};
 const layout=(board,list)=>list.map((r,i)=>{const gi=Math.max(0,board.groups.findIndex(x=>x.name===r.values[col('Idea Group')])),n=list.slice(0,i).filter(o=>o.values[col('Idea Group')]===r.values[col('Idea Group')]).length;return {ideaId:r.id,x:180+gi*600+(n%2)*270,y:200+Math.floor(n/2)*200,version:1};});
 const scenes={PVBRD0001:[
  {id:'pv-f1',kind:'frame',x:120,y:120,width:1760,height:760,text:'Q1 content ideas',color:'#8a94a6'},
  {id:'pv-t1',kind:'text',x:160,y:930,width:520,height:60,text:'Shortlist by Friday · ตัวอย่าง',color:'#526b96'},
  {id:'pv-l1',kind:'link',x:1960,y:200,width:300,height:118,text:'Synthetic link card used by the preview harness.',color:'#8a94a6',url:'https://example.com/preview-reference',title:'Preview reference page'},
  {id:'pv-r1',kind:'rectangle',x:1960,y:380,width:300,height:140,text:'Budget check',color:'#16a34a'},
  {id:'pv-a1',kind:'arrow',x:0,y:0,width:100,height:100,text:'',color:'#526b96',from:'PV-IDEA-01',to:'PV-IDEA-03'},
  {id:'pv-p1',kind:'pen',x:1980,y:560,width:260,height:90,text:'',color:'#db2777',points:[0,.8,.2,.2,.4,.7,.6,.1,.8,.6,1,.3]},
 ]};
 const boardId=params.get('board')||'';
 if(!boardId){
  const summaries=mine.map(b=>{const list=rows.filter(r=>r.values[col('Board ID')]===b.id&&!r.values[col('Archived At')]),preview=[...layout(b,list).map(p=>({x:p.x,y:p.y,w:250,h:150,c:(b.groups.find(g=>g.name===rows.find(r=>r.id===p.ideaId).values[col('Idea Group')])||{color:'#fff0aa'}).color})),...(scenes[b.id]||[]).filter(i=>['frame','rectangle','link','text'].includes(i.kind)).map(i=>({x:i.x,y:i.y,w:i.width,h:i.height,c:i.kind==='frame'?'':i.kind==='link'?'#cbd5e1':i.color}))];return {...b,favorite:true,archived:false,folder:'Campaigns',cover:'',ideas:list.length,edited:iso(-1,9),created:iso(-40,9),preview};});
  summaries.push({id:'PVBRD0003',name:'Preview · Empty board with a much longer name to check wrapping on small screens',description:'',owner:ME.email,version:1,groups:boards[0].groups,favorite:false,archived:false,folder:'',cover:'#d9e8ff',ideas:0,edited:iso(-6,9),created:iso(-9,9),preview:[]});
  summaries.push({id:'PVBRD0004',name:'Preview · Archived workshop',description:'Kept for reference.',owner:ME.email,version:1,groups:boards[0].groups,favorite:false,archived:true,folder:'',cover:'',ideas:3,edited:iso(-30,9),created:iso(-60,9),preview:[]});
  summaries.push({...teamBoard,favorite:false,archived:false,folder:'',cover:'#e7defa',ideas:teamRows.length,edited:iso(-1,9),created:iso(-20,9),preview:layout(teamBoard,teamRows).map(p=>({x:p.x,y:p.y,w:250,h:150,c:'#fff0aa'}))});
  return {boards:summaries,templates:[],reviewer:true,user,team:{view:true,edit:true}};
 }
 if(boardId==='_unassigned')return {data:{headers,schema:{headers,fields},rows:rows.filter(r=>!r.values[col('Board ID')]),total:1,nextOffset:null},boards:mine,positions:[],scene:{items:[],version:0},links:[],canEdit:true,reviewer:true,user};
 if(boardId==='PVTEAM001')return {data:{headers,schema:{headers,fields},rows:teamRows,total:teamRows.length,nextOffset:null},board:teamBoard,boards:[teamBoard],positions:layout(teamBoard,teamRows),scene:{items:[],version:1},links:[],canEdit:true,reviewer:true,user,team:teamExtras,shareTo:[]};
 const chosen=mine.find(b=>b.id===boardId)||(boardId==='PVBRD0003'?{...mine[0],id:'PVBRD0003',name:'Preview · Empty board with a much longer name to check wrapping on small screens',description:''}:null);
 if(!chosen)return fail(404,'This board is unavailable.');
 const onBoard=rows.filter(r=>r.values[col('Board ID')]===boardId);
 return {data:{headers,schema:{headers,fields},rows:onBoard,total:onBoard.length,nextOffset:null},board:chosen,boards:mine,positions:layout(chosen,onBoard),scene:{items:scenes[boardId]||[],version:1},links:[{ideaId:'PV-IDEA-01',kind:'task',recordId:'PV-T014',title:'',at:iso(-2,9)}],canEdit:true,reviewer:true,user,team:null,shareTo:[{id:teamBoard.id,name:teamBoard.name}]};
}

// ---- /api/ugc ------------------------------------------------------------------------------------------------
function ugcData(){
 const creator=(i,name,platform,followers,status)=>({'Creator ID':'PV-CR'+pad(i),'Creator Name':name,'Primary Platform':platform,'Primary Followers':followers,'Creator Status':status,'Metrics Updated':day(-i*4),'Created At':iso(-40+i,10),'Contact Email':'creator'+i+'@example.test'});
 const creators=[creator(1,'Preview Creator · Travel with Sample','Instagram',48200,'Active'),creator(2,'Preview Creator · กินเที่ยวตัวอย่าง','TikTok',126000,'Active'),creator(3,'Preview Creator · Slow Journeys Demo','YouTube',15400,'Active'),creator(4,'Preview Creator · Family Trips Mock','Facebook',8900,'Prospect'),creator(5,'Preview Creator · Backpack Placeholder','Instagram',3100,'Inactive')];
 const collab=(i,creatorId,tour,offset,suggested,approved,status,reporting,owner,confirmed)=>({'Collaboration ID':'PV-UGC-'+pad(i),'Creator ID':creatorId,'Experience / Tour':tour,'Experience Date':day(offset),'Request Date':day(offset-20),'Suggested Discount (%)':suggested,'Proposed Discount (%)':suggested,'Approved Discount (%)':approved,'Collaboration Status':status,'Reporting Status':reporting,'Assigned To':pick(PEOPLE,owner).name,'Request Owner':ME.name,'Confirmed Date':confirmed?day(offset-12):'','Project ID':i%2?'PV-P001':'','Created At':iso(offset-20,9)});
 const collaborations=[
  collab(1,'PV-CR01','Preview · Chiang Rai Hill-Tribe Homestay 2D1N',-14,50,50,'Completed','Verified',2,true),
  collab(2,'PV-CR02','Preview · เดินเมืองเก่าน่าน ชิมอาหารพื้นถิ่น',-3,30,30,'Awaiting Report','Pending Review',8,true),
  collab(3,'PV-CR03','Preview · Bangkok Canal Community Half Day',6,50,'','Pending Approval','Not started',2,false),
  collab(4,'PV-CR01','Preview · Andaman Sea Gypsy Village 3D2N',23,100,'','Under Evaluation','Not started',0,false),
  collab(5,'PV-CR04','Preview · CSR ปลูกป่าชายเลนกับชุมชน',12,30,30,'Confirmed','Not started',8,true),
  collab(6,'PV-CR02','Preview · Chiang Rai Hill-Tribe Homestay 2D1N',-30,50,50,'Awaiting Report','Overdue',2,true),
 ];
 return {creators,collaborations};
}
const ugcCapabilities={version:'preview',permissions:{staff:true,marketing:true,approve:true,finance:true,financeEdit:true,admin:true,email:ME.email},writeActions:[]};
function ugc(params){
 const {creators,collaborations}=ugcData(),action=params.get('action');
 const pageOf=records=>({records,total:records.length,nextOffset:null});
 if(action==='getCapabilities')return {data:ugcCapabilities};
 if(action==='getCreators')return {data:pageOf(creators)};
 if(action==='getCollaborations')return {data:pageOf(collaborations)};
 if(action)return fail(404,'Preview: this UGC detail has no synthetic data.');
 return {configured:true,canConfigure:false,canEdit:true,capabilities:ugcCapabilities,
  overview:{creators:creators.length,collaborations:collaborations.length,pendingApprovals:2,overdue:1,submitted:1,verified:3,deliverables:9,completionRate:3/9,reportedViews:184300,reportedEngagements:12640,financials:{discounts:15400,directCosts:4200}},
  creators:pageOf(creators),collaborations:pageOf(collaborations),
  rules:{reportTtlDays:30,
   guidelines:[{'Tier / Discount (%)':30,'Minimum Score':40,'Target Deliverables':'1 Reel + 3 Stories','Additional Conditions':'Tag the community page','Active':'Yes'},{'Tier / Discount (%)':50,'Minimum Score':60,'Target Deliverables':'2 Reels + 5 Stories','Additional Conditions':'Share raw footage','Active':'Yes'},{'Tier / Discount (%)':100,'Minimum Score':85,'Target Deliverables':'1 long video + 2 Reels + 5 Stories','Additional Conditions':'Management approval required','Active':'Yes'}],
   settings:[{Category:'Followers','Option / Key':'10k–50k','Value / Score':20,Description:'Preview scoring row'},{Category:'Followers','Option / Key':'50k+','Value / Score':30,Description:'Preview scoring row'},{Category:'Engagement rate','Option / Key':'3%+','Value / Score':25,Description:'ตัวอย่างเกณฑ์การให้คะแนน'},{Category:'Audience fit','Option / Key':'Community travel','Value / Score':25,Description:'Preview scoring row'}]}};
}
function ugcIntegration(){
 const {creators,collaborations}=ugcData();
 return {data:{creators:creators.map(c=>({id:c['Creator ID'],name:c['Creator Name'],platform:c['Primary Platform'],status:c['Creator Status']})),content:[{id:'PV-C001',title:'Preview · 5 เหตุผลที่ต้องไปนอนโฮมสเตย์เชียงราย',status:'Ready to Post',date:day(0),platform:'Local Alike: Facebook, Local Alike: Instagram',projectId:'PV-P001',creatorIds:['PV-CR01'],deliverableId:'',warnings:[]}],collaborations:collaborations.map(c=>({id:c['Collaboration ID'],creatorId:c['Creator ID'],projectId:c['Project ID'],name:c['Experience / Tour'],status:c['Collaboration Status']})),deliverables:[],projects:[{id:'PV-P001',name:'Preview · Chiang Rai Homestay Launch',type:'Project',status:'Active'},{id:'PV-P002',name:'Preview · Green Season Campaign',type:'Campaign',status:'At Risk'}],warnings:[],capabilities:{creatorLinks:true,deliverableLinks:true,projectLinks:true,generation:false,publication:false,kpiSync:false}}};
}

// ---- /api/company --------------------------------------------------------------------------------------------
let modules=null;
try{
 const out=path.join(os.tmpdir(),'localalike-preview-company-modules.cjs');
 require('esbuild').buildSync({stdin:{contents:"export {COMPANY_MODULES} from './lib/company/modules';",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:out,alias:{'@':process.cwd()},logLevel:'silent'});
 delete require.cache[out];modules=require(out).COMPANY_MODULES;
}catch(error){console.error('[preview] company modules unavailable:',error.message);}
const TITLES=['Preview · Chiang Rai homestay partner review','Preview · ตรวจความพร้อมก่อนออกเดินทาง','Preview · Green season campaign plan','Preview · Quarterly community visit','Preview · เอกสารอ้างอิงสำหรับทีม','Preview · Andaman join tour follow-up — a deliberately long record title to check wrapping on narrow screens','Preview · Supplier onboarding checklist'];
function company(params){
 if(!modules)return undefined;
 const key=params.get('module')||'',config=Object.prototype.hasOwnProperty.call(modules,key)?modules[key]:null;
 if(!config)return fail(404,'Unknown workspace.');
 if(params.get('sources')==='1'){
  const label={studio:'Studio',sales:'Sales pipeline',companyWork:'Company work',tasks:'Tasks',workforce:'AI Workforce',companyApprovals:'Company approvals',partnerships:'Partnership projects',content:'Content',bookings:'Bookings',incidents:'Operations',projects:'Projects',team:'Team directory',assets:'Shared assets',leads:'Leads'};
  const statuses=['In Progress','Needs review','Completed','Waiting','Active'];
  return {sources:config.sources.map((kind,s)=>({kind:label[kind]||kind,error:'',rows:[0,1,2].map(i=>({id:'PV-'+kind.slice(0,3).toUpperCase()+'-'+pad(s*3+i+1),title:pick(TITLES,s*2+i)+' · '+(label[kind]||kind),status:pick(statuses,s+i),owner:pick(PEOPLE,s+i+1).name,date:day(i*4-3+s),href:'/',source:label[kind]||kind}))}))};
 }
 const value=(field,label,i)=>/date$/i.test(field)?day(i*5-6):field==='amount'?String(4500*(i+1)):field==='url'?'https://example.test/preview/'+key+'/'+(i+1):/email/i.test(label)?pick(PEOPLE,i+1).email:field==='phone'?'+66 00 000 02'+pad(i):field==='project'||field==='booking'?'PV-P00'+(i%4+1):field==='period'?'Q'+(i%4+1)+' preview':'Preview '+label.split(' / ')[0].toLowerCase()+' '+(i+1);
 const records=config.readOnly?[]:Array.from({length:6},(_,i)=>{const at=iso(-i*2-1,10+i);return {id:'COR-PV'+key.slice(0,4).toUpperCase()+'-000'+(i+1),module:key,revision:i%3+1,title:pick(TITLES,i+key.length),status:pick(config.statuses,i),notes:'Synthetic preview record.\n\n- รายการตรวจสอบตัวอย่าง\n- Second synthetic checklist line',fields:Object.fromEntries(Object.entries(config.fields).map(([field,label])=>[field,value(field,label,i)])),createdBy:pick(PEOPLE,i).email,updatedAt:at,history:[{at,actor:pick(PEOPLE,i).email,action:'save',text:'Record saved (synthetic preview history).',requestId:'pv-'+key+'-'+i,fingerprint:'pv'}]};});
 return {records,canEdit:!config.readOnly,canApprove:true,actor:ME.email,observedAt:new Date().toISOString()};
}

exports.handle=(pathname,params)=>{
 if(pathname==='/api/website')return website(params);
 if(pathname==='/api/website/orders')return websiteOrders(params);
 if(pathname==='/api/website/payments')return websitePayments(params);
 if(pathname==='/api/website/requests')return websiteRequests(params);
 if(pathname==='/api/ideas')return ideas(params);
 if(pathname==='/api/ideas/file')return fail(404,'Not found');
 if(pathname==='/api/ugc')return ugc(params);
 if(pathname==='/api/ugc/links'&&params.get('mode')==='integration')return ugcIntegration();
 if(pathname==='/api/company')return company(params);
 return undefined;
};
