// Synthetic audit log for the preview, filtered and paged the way the real address answers.
const {PEOPLE,iso,pick}=require('./people.cjs');
const DEPARTMENTS={marketing:'Marketing',sales:'Sales',operations:'Operations',projects:'Project Teams',finance:'Finance',central:'Central Team'};
const EVENTS=[
 ['marketing','Updated Studio record','แก้ไขรายการใน Studio','','PATCH','/api/studio','TASK-1042','Caption for the Phang Nga community trip',['Status','Deadline'],200,'ok'],
 ['sales','Made a payment link for booking','สร้างลิงก์ชำระเงินของการจอง','pay-link','POST','/api/website/orders','order_01HZX3','',['amount','note'],200,'ok'],
 ['people','Changed the organization details of person or department','เปลี่ยนข้อมูลองค์กรของบุคคลหรือแผนก','organization','POST','/api/people','niran.demo@example.test','',['department','position','team','manager','employment','employeeId'],403,'refused'],
 ['work','Approved approval step','อนุมัติขั้นตอนอนุมัติ','decide.approve','POST','/api/approvals','TASK-0998','',['note'],200,'ok'],
 ['finance','Saved expense claim','บันทึกการเบิกค่าใช้จ่าย','save','POST','/api/company','expense-20261104-long-identifier-for-wrapping-001','Boat hire for the Koh Yao Noi field survey with a title long enough to need a second line',['fields','status'],409,'failed'],
 ['marketing','Changed access to annual marketing plan','เปลี่ยนสิทธิ์แผนการตลาดประจำปี','grant','POST','/api/marketing-direction/workspace','2027','',['email','level'],200,'ok'],
 ['sharing','Wrote in shared work','เขียนข้อความในงานที่แชร์ไว้','review-message','POST','/api/external-collaboration','','',['message'],200,'ok'],
];
const ROWS=Array.from({length:137},(_,i)=>{const e=pick(EVENTS,i),p=pick(PEOPLE,i*5+1),outside=e[0]==='sharing';return {id:137-i,at:iso(-i*0.21),email:outside?'guest@partner.example.test':p.email,name:outside?'guest@partner.example.test':p.name,department:outside?'Outside collaborators':DEPARTMENTS[p.department]||'Unassigned',category:e[0],label:e[1],labelTh:e[2],action:e[3],method:e[4],path:e[5],recordId:e[6],recordName:e[7],fields:e[8],status:e[9],outcome:e[10]};});
exports.handle=(pathname,params)=>{
 if(pathname!=='/api/audit-log')return undefined;
 const get=name=>params.get(name)||'',q=get('q').toLowerCase(),day=row=>new Date(Date.parse(row.at)+7*3600e3).toISOString().slice(0,10);
 const found=ROWS.filter(row=>(!get('person')||row.email===get('person'))&&(!get('department')||row.department===get('department'))&&(!get('category')||row.category===get('category'))&&(!get('from')||day(row)>=get('from'))&&(!get('to')||day(row)<=get('to'))&&(!q||JSON.stringify(row).toLowerCase().includes(q)));
 const size=50,page=Math.min(Number(get('page'))||0,Math.max(0,Math.ceil(found.length/size)-1));
 const people=[...new Map(ROWS.map(row=>[row.email,{email:row.email,name:row.name}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
 return {rows:found.slice(page*size,(page+1)*size),total:found.length,page,size,people,departments:[...new Set(ROWS.map(row=>row.department))].sort()};
};
