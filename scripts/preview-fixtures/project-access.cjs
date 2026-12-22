// Synthetic data for Manage Access. Everything is invented ("Preview …", example.test). GET only.
// The collaborator's project workspace uses the shared Studio fixture (studio.cjs) for PV-P001.
const all=(l,o={})=>({details:l,team:l,content:l,tasks:l,timeline:l,partners:l,documents:l,history:'view',kpis:'hide',budget:'hide',finance:'hide',...o});
const NONE={approve:false,publish:false};
const PRESETS={
 project_manager:{label:'Project Manager',summary:'Edits all project work. Views KPIs and budget.',levels:all('edit',{kpis:'view',budget:'view'}),authority:{approve:true,publish:true}},
 project_editor:{label:'Project Editor',summary:'Edits all project work. KPIs, budget and finance stay hidden.',levels:all('edit'),authority:NONE},
 content_editor:{label:'Content Editor',summary:'Creates and schedules content and its tasks. Cannot approve or publish.',levels:all('view',{content:'edit',tasks:'edit'}),authority:NONE},
 content_publisher:{label:'Content Editor & Publisher',summary:'Content Editor who may also approve auto-post and publish for this project.',levels:all('view',{content:'edit',tasks:'edit'}),authority:{approve:true,publish:true}},
 task_editor:{label:'Task Editor',summary:'Updates tasks. Views everything else.',levels:all('view',{tasks:'edit'}),authority:NONE},
 contributor:{label:'Contributor',summary:'Works on assigned tasks and files.',levels:all('view',{tasks:'edit',documents:'edit'}),authority:NONE},
 viewer:{label:'Viewer',summary:'Views project work. Changes nothing.',levels:all('view'),authority:NONE},
 finance_reviewer:{label:'Finance & KPI Reviewer',summary:'Views KPIs, budget and financial records.',levels:all('hide',{details:'view',kpis:'view',budget:'view',finance:'view'}),authority:NONE}};
const soon=new Date(Date.now()+6*86400000).toISOString().slice(0,10);
const person=(email,name,preset,extra={})=>({email,name,levels:PRESETS[preset].levels,authority:PRESETS[preset].authority,preset,duration:'none',expiresAt:null,fixedExpiry:null,expired:false,kind:'grant',editable:true,internal:/@localalike\.example\.test$/.test(email),staff:/@localalike\.example\.test$/.test(email),revision:1,...extra});
const listing={project:{id:'PV-P001',name:'Preview · Chiang Rai Homestay Launch',end:'2027-01-31'},collaborators:[
 {email:'owner@localalike.example.test',name:'Preview Owner',levels:null,authority:null,preset:null,duration:null,expiresAt:null,fixedExpiry:null,expired:false,kind:'owner',editable:false,internal:true,staff:true,revision:null},
 {email:'lead@localalike.example.test',name:'Preview Lead',levels:null,authority:null,preset:null,duration:null,expiresAt:null,fixedExpiry:null,expired:false,kind:'project-owner',editable:false,internal:true,staff:true,revision:null,note:'Project owner, including KPIs and budget.'},
 person('ari.creator@example.test','Preview Ari','project_editor',{note:'Access from before roles: works as Project Editor.'}),
 person('bo.writer@example.test','Preview Bo','content_publisher',{duration:'project',expiresAt:'2027-01-31T16:59:59.000Z'}),
 person('cam@localalike.example.test','Preview Cam','content_editor',{duration:'date',fixedExpiry:soon,expiresAt:soon+'T16:59:59.000Z',warning:'Ends '+soon}),
 person('dee.finance@example.test','Preview Dee','finance_reviewer')],
 history:[{email:'bo.writer@example.test',actor:'owner@localalike.example.test',summary:'Role: Content Editor → Content Editor & Publisher; Approve media and auto-post: off → on; Publish now and cancel: off → on',at:new Date(Date.now()-3600000).toISOString()},{email:'cam@localalike.example.test',actor:'owner@localalike.example.test',summary:'Access added as Content Editor; access duration: until '+soon,at:new Date(Date.now()-86400000).toISOString()}],
 directory:[{name:'Preview Eve',email:'eve@localalike.example.test'},{name:'Preview Fah',email:'fah@localalike.example.test'},{name:'Preview Cam',email:'cam@localalike.example.test'}],
 presets:Object.entries(PRESETS).map(([id,p])=>({id,label:p.label,summary:p.summary,authority:p.authority})),
 functions:{operational:[['details','Details'],['team','Team'],['content','Content'],['tasks','Tasks'],['timeline','Timeline'],['partners','Partners'],['documents','Documents']].map(([id,label])=>({id,label})),sensitive:[['kpis','KPIs'],['budget','Budget'],['finance','Financial records']].map(([id,label])=>({id,label}))},
 authority:[{id:'approve',label:'Approve media and auto-post',detail:'Approves final media and turns on automatic posting.'},{id:'publish',label:'Publish now and cancel',detail:'Publishes immediately or cancels a scheduled post.'}],
 contentIncludes:['Create and duplicate content','Captions for each destination','Upload and reorder media','Choose approved destinations','Schedule and reschedule','Linked production tasks','Comments and versions','Preview posts'],
 durations:{project:'Until project ends',none:'No expiry',date:'Custom date'}};
exports.handle=(pathname,params)=>{
 if(pathname!=='/api/project-access')return undefined;
 const preview=params.get('preview');
 if(preview){const c=listing.collaborators.find(x=>x.email===preview);if(!c||!c.levels)return {access:null};const names={details:'Details',team:'Team',content:'Content',tasks:'Tasks',timeline:'Timeline',partners:'Partners',documents:'Documents',history:'History',kpis:'KPIs',budget:'Budget',finance:'Financial records'};const by=l=>Object.entries(c.levels).filter(([,v])=>v===l).map(([k])=>names[k]);
  return {access:{preset:c.preset,expired:false,expiresAt:c.expiresAt,canEdit:by('edit'),canView:by('view'),restricted:by('hide'),authority:listing.authority.filter(a=>c.authority[a.id]).map(a=>a.label),counts:{content:4,tasks:6}}};}
 return listing;
};
