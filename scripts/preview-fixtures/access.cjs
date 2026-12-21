// /api/people* — the People & Access workspace on the synthetic cast. Nobody here is a real person.
const {ME,PEOPLE,iso}=require('./people.cjs');
const team=require('./team.cjs');
const LABEL={marketing:'Marketing',sales:'Sales',operations:'Operations',projects:'Project Teams',finance:'Finance',central:'Central Team'};
const DEPARTMENTS=['C-Levels','Marketing','Central Team','Sales','Operations','Project Teams','Finance','Local Aroi','Local Alot'];
const units=()=>[...DEPARTMENTS.map((name,index)=>({id:'U-PV-'+index,name,parent:'',kind:'department',sort:index,archived:false})),
 {id:'U-PV-T1',name:'Content Team',parent:'U-PV-1',kind:'team',sort:0,archived:false},{id:'U-PV-T2',name:'Creative Team',parent:'U-PV-1',kind:'team',sort:1,archived:false}];
const HEAD={marketing:'pim.example@example.test',sales:'somchai.sample@example.test',projects:'tawan.mockup@example.test'};
const TEAM={'niran.demo@example.test':'Content Team','ploy.placeholder@example.test':'Creative Team'};
const NICK=['Mali','Chai','Ni','Ploy','Krit','Nong','Wan','Dao','Pim','Lek','Fah','Long'];
function people(){
 const members=team.members();
 return PEOPLE.map((person,index)=>{
  const member=members.find(item=>item.email===person.email),owner=index===0,head=HEAD[person.department];
  const access=member?{role:member.role,granted:owner||member.accessGranted,permissions:member.permissions,projectIds:member.projectIds??null,directProjects:member.directProjects||[],projectOwners:member.projectOwners||[]}:undefined;
  return {id:'P-00000000-0000-4000-8000-'+String(index).padStart(12,'0'),email:person.email,displayName:index===2?'Niran D.':'',nickname:NICK[index]||'',language:index%3?'th':'en',phone:index<9?'08'+String(10000000+index*1234567).slice(0,8):'',workContact:index%2?'LINE: '+person.email.split('.')[0]:'',intro:index===0?'Leads marketing and keeps the content calendar moving.':'',skills:index%2?['Content','Community']:['Sales'],timezone:'Asia/Bangkok',appearance:'system',notices:{},
   employeeId:'LA-'+String(100+index),department:owner?'C-Levels':LABEL[person.department]||'',team:TEAM[person.email]||'',position:person.title,manager:owner?'':head&&head!==person.email?head:ME.email,employmentType:index===3?'Outsource':index===9?'Part-time':'Full-time',kind:index===3?'External':'Internal',status:'',photo:0,updatedAt:iso(-20+index),
   name:person.name,teamId:member?.teamId||null,teamStatus:member?.teamStatus||'Active',projects:access?[...new Set([...(access.projectIds||[]),...access.directProjects,...access.projectOwners])]:[],access};
 });
}
const history=email=>[
 {id:4,at:iso(-1,15,40),actor:ME.email,subject:email,kind:'preview',summary:'Access previewed (read-only)'},
 {id:3,at:iso(-6,11,5),actor:ME.email,subject:email,kind:'access',summary:'Access changed: Reports No access → View; Link Tracker View → Edit'},
 {id:2,at:iso(-30,9,20),actor:ME.email,subject:email,kind:'organization',summary:'Organization updated: department, manager'},
 {id:1,at:iso(-90,14,0),actor:email,subject:email,kind:'profile',summary:'Profile updated: nickname, phone'},
];
exports.handle=(pathname,searchParams)=>{
 const route=pathname.replace(/\/+$/,''),params=searchParams||new URLSearchParams();
 if(route==='/api/people')return {people:people(),units:units(),projects:team.PROJECTS.map(([id,name])=>({id,name})),me:ME.email,role:'owner',can:{access:true,org:true,admin:true}};
 if(route==='/api/people/me'){const me=people()[0];return {profile:me,name:me.name,role:'owner',external:false,projects:[]};}
 if(route==='/api/people/photo')return {__status:404,body:{error:'No photo'}};
 if(route==='/api/people/insight'){
  const view=params.get('view'),email=params.get('email')||'';
  if(view==='identities')return {people:people().map(person=>({id:person.id,email:person.email,name:person.displayName||person.name,nickname:person.nickname,photo:0}))};
  if(view==='history')return {entries:history(email)};
  if(view==='preview'){const person=people().find(item=>item.email===email),access=person?.access;if(!person)return {__status:404,body:{error:'Person not found.'}};
   const granted=!!access?.granted,direct=access?.directProjects||[],owned=access?.projectOwners||[];
   return {email,role:granted?access.role:null,granted,owner:access?.role==='owner',permissions:granted?access.permissions:null,scope:access?.projectIds??null,ownedProjects:owned,directProjects:direct,projects:[...new Set([...(access?.projectIds||[]),...direct])].map(id=>({id,owner:owned.includes(id),restricted:direct.includes(id),kpis:!direct.includes(id),budget:!direct.includes(id)}))};}
 }
 return undefined;
};
