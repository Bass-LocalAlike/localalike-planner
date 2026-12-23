// Synthetic shared approval steps for the local preview: /api/approvals and /api/workflow-templates (read-only).
// PV-C001 has two finished tasks and an active "Approve final creative"; PV-C004 shows a waiting approval
// and a second approval stage. Nobody here is real; writes stay disabled in the preview server.
const {ME,PEOPLE,iso}=require('./people.cjs');
const person=i=>PEOPLE[i];
const base=(task,recordId,title,approver,extra)=>({task,recordType:'Content',recordId,title,purpose:'final_creative',approver:approver.email,approverName:approver.name,
 requester:person(2).email,requesterName:person(2).name,mode:'selected',prerequisites:[],deadline:{kind:'hours',value:4},blocking:true,message:'',destinations:[],state:'planned',
 round:1,revision:3,activatedAt:null,dueAt:null,decidedBy:null,decidedAt:null,attention:null,createdAt:iso(-2),updatedAt:iso(0),href:'/studio?item=Planner%3A'+recordId+'&tab=Tasks&approval='+task,...extra});
const approvals={
 'PV-C001':[base('PV-T013','PV-C001','Approve final creative',ME,{prerequisites:['PV-T001','PV-T002'],effectivePrerequisites:['PV-T001','PV-T002'],state:'active',activatedAt:iso(0,11,15),dueAt:iso(0,15,15),
  message:'Please check the caption and the five carousel frames before Friday’s post.',progress:{met:true,done:2,total:2,waiting:[],missing:[]}})],
 'PV-C004':[
  base('PV-T016','PV-C004','Approve final cut',person(2),{prerequisites:['PV-T004','PV-T005'],effectivePrerequisites:['PV-T004','PV-T005'],progress:{met:false,done:0,total:2,waiting:['PV-T004','PV-T005'],missing:[]}}),
  base('PV-T017','PV-C004','Publishing approval',ME,{purpose:'publishing',mode:'previous',effectivePrerequisites:['PV-T003','PV-T004','PV-T005','PV-T016'],progress:{met:false,done:1,total:4,waiting:['PV-T004','PV-T005','PV-T016'],missing:[]}}),
 ],
};
const events={
 'PV-T013':[['created','Approval step created by '+person(2).name,-1],['activated','Approval activated · assigned to '+ME.name,0]],
 'PV-T016':[['created','Approval step created by '+person(2).name,-1]],
};
const templates=[
 {id:'builtin-video',name:'Video production',scope:'built-in',recordType:'Content',steps:[{title:'Prepare creative brief',kind:'task',offsetDays:-10},{title:'Approve concept',kind:'approval',offsetDays:-9,approval:{prerequisites:[0]}},{title:'Shortlist footage',kind:'task',offsetDays:-6},{title:'Edit video',kind:'task',offsetDays:-3},{title:'Write caption',kind:'task',offsetDays:-3},{title:'Approve final creative',kind:'approval',offsetDays:-2,approval:{prerequisites:[3,4]}},{title:'Prepare publication',kind:'task',offsetDays:-1}]},
 {id:'builtin-artwork',name:'Standard artwork',scope:'built-in',recordType:'Content',steps:[{title:'Write caption',kind:'task',offsetDays:-3},{title:'Design artwork',kind:'task',offsetDays:-2},{title:'Approve final creative',kind:'approval',offsetDays:-1,approval:{prerequisites:[0,1]}}]},
];
/** Approval views by task id, for labelling preview task rows the way attachApprovals does. */
exports.live=()=>Object.fromEntries(Object.values(approvals).flat().map(a=>[a.task,{state:a.state,title:a.title,approverName:a.approverName,dueAt:a.dueAt,round:a.round,blocking:a.blocking}]));
exports.handle=(pathname,params)=>{
 if(pathname==='/api/approvals'){
  if(params.get('mine')){const all=Object.values(approvals).flat();return {needsDecision:all.filter(a=>a.state==='active'&&a.approver===ME.email),upcoming:all.filter(a=>a.state==='planned'&&a.approver===ME.email),sent:[]};}
  const id=(params.get('record')||'').split(':')[1]||'',list=approvals[id]||[];
  return {approvals:list,events:list.flatMap(a=>(events[a.task]||[]).map(([kind,summary,offset])=>({task:a.task,round:1,kind,actor:'preview',summary,at:iso(offset,offset?10:11,offset?0:15)}))),canManage:true,deadline:null,people:PEOPLE.slice(0,6).map(({name,email})=>({name,email}))};
 }
 if(pathname==='/api/workflow-templates')return {templates,project:'PV-P001',canOrganization:true};
 return undefined;
};
