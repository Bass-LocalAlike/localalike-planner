// Synthetic lists for Sales, Operations, Finance, customers and website chats, so those pages can be looked at with
// rows in them. Everything is invented.
const {day,iso}=require('./people.cjs');
const TRIPS=['Preview · Chiang Rai Hill-Tribe Homestay 2D1N','Preview · Join tour: Nan old town, weaving and a slow walk through the rice terraces 3D2N','Preview · Company outing for a long organisation name','Preview · Bangkok canal walk'];
const PEOPLE=['Preview Guest Alpha','ตัวอย่าง ลูกค้าชื่อยาวพอสมควร','Preview Holdings Co., Ltd.','Preview Guest Bravo'];
const id=n=>'LA-261231-0000PV0'+n;
const journeyRow=(n,flow,step,next,extra={})=>({key:'o'+n,flow,step,next,who:PEOPLE[n%4],trip:TRIPS[n%4],date:day(n*4),people:n+1,amount:390000*(n+1),currency:'thb',owner:n%2?'mali.preview':'',done:false,extras:false,open:{href:'/bookings?order='+id(n),label:'Open booking'},orderId:id(n),created:iso(-n,9),...extra});
const journey={rows:[journeyRow(1,'standard',1,'Waiting for the customer to pay.'),journeyRow(2,'standard',2,'Confirm the trip with the community, then tell the customer.',{action:'take-order'}),journeyRow(3,'standard',3,'Ask how the trip went.',{unconfirmed:true}),journeyRow(4,'join',3,'Waiting for the customer to pay.',{minimum:8}),
  {...journeyRow(5,'private',1,'Write the itinerary and the quotation, then share them.',{action:'take-request'}),orderId:undefined,requestId:'req-preview-1',open:{href:'/pipeline',label:'Open request'}},{...journeyRow(6,'standard',0,'Answer the question, then send the booking page.'),orderId:undefined,requestId:'req-preview-2',open:{href:'/pipeline',label:'Open request'}}],
  counts:{standard:4,join:1,private:1},insight:{paidThisMonth:3510000,travellersThisMonth:21,waiting:3,startingSoon:2},revisions:{},edit:true};
const trip=(n,stage,extra={})=>({key:'t'+n,title:TRIPS[n%4],flow:['standard','join','private','standard'][n%4],unconfirmed:n===3,stage,date:day(n*3),people:n*3+2,seatsMax:n%2?20:0,amount:1170000*(n+1),owners:n%2?['mali.preview']:[],projectId:n%2?'PRJ-PV'+n:'',next:'Confirm the booking with the community and the driver.',bookings:PEOPLE.slice(0,n%4+1).map((customer,i)=>({id:id(i),customer,people:i+1,confirmed:i%2===0,check:i===3,owner:'mali.preview',amount:390000*(i+1)})),...extra});
const payment=(n,state,projectId='')=>({id:id(n),date:iso(-n,10),customer:PEOPLE[n%4],trip:TRIPS[n%4],travel:day(n*5),amount:780000*(n+1),currency:'thb',state,projectId});
const customer=(n,kind='person')=>({id:(kind==='person'?'CUS':'ORG')+'-PREVIEW00'+n,kind,name:PEOPLE[n%4],orgType:'company',classes:[],owner:n%2?'Mali Preview':'',email:n===3?'':'guest.with.a.long.address.'+n+'@example.test',phone:'+66 00 000 000'+n,related:n%2?'Preview Holdings Co., Ltd.':'',lifecycle:['New lead','Customer','Repeat customer','Lapsed'][n%4],stage:['lead','customer','repeat','lapsed'][n%4],trips:n,upcoming:n%2,requests:n===2?1:0,lastActivity:day(-n)});
const chat=(n,lastFrom,status='open')=>({id:'chat-preview-'+n,name:PEOPLE[n%4],lastFrom,lastText:'Preview message: is there still room on Saturday, and can you pick us up from the hotel?',updated:iso(0,9,n),lang:n%2?'th':'en',status});
exports.handle=(pathname,params)=>{
 if(pathname==='/api/sales/journey')return journey;
 if(pathname==='/api/operations/trips')return {today:day(0),trips:[trip(0,'today'),trip(1,'confirm'),trip(2,'ready'),trip(3,'confirm'),trip(5,'feedback',{date:day(-3)})]};
 if(pathname==='/api/finance/payments')return {today:day(0),received:[payment(1,'paid','PRJ-PV1'),payment(2,'check'),payment(3,'cancelled'),payment(4,'paid')],awaiting:[1,2,3].map(n=>({key:'a'+n,customer:PEOPLE[n%4],trip:TRIPS[n%4],travel:day(n*6),amount:390000*n,state:'Payment link sent',href:'/bookings?order='+id(n)})),totals:{thisMonth:7020000,awaiting:2340000,toCheck:1,noProject:3},refunds:{[id(4)]:{paid:3900000,refunded:500000,net:3400000,state:'partial',rows:[]}},canRecordRefunds:true};
 if(pathname==='/api/crm'&&!params.get('id')&&params.has('page')){
  const view=params.get('view')||'customers',items=[1,2,3,4].map(n=>customer(n,view==='organizations'?'organization':'person')),card=n=>({id:'CUS-PREVIEW00'+n,name:PEOPLE[n%4],createdAt:iso(-n,9),source:'website',contacts:['guest.'+n+'@example.test'],records:{website_order:n,website_request:1}});
  return {counts:{customers:4,organizations:4,duplicates:1},access:{edit:true,merge:true,money:true},items,total:120,pairs:[{reason:'Same phone number',at:iso(-1,9),a:card(1),b:card(2)}],value:{payingCustomers:3,repeatCustomers:1,repeatRate:33,byCurrency:{thb:{net:7020000,bookings:4,averageNetPerCustomer:2340000,refunded:500000}},basis:'Paid bookings less refunds on record.'}};
 }
 if(pathname==='/api/website/chats'&&params.has('filter'))return {chats:[chat(1,'visitor'),chat(2,'staff'),chat(3,'visitor','closed')],total:3,waiting:1,canEdit:true};
 return undefined;
};
