'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Minus,MoreHorizontal,Plus} from 'lucide-react';
import {ChevronDown} from '@/components/ui/chevron';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {Input} from '@/components/ui/input';
import {departmentNames,departmentsOf,reportingLoop,shownName,unassigned,type OrgUnit,type Person} from '@/lib/people/model';
import {PersonAvatar} from './person-avatar';
import AgentCharacter from '@/app/workforce/agent-character';
import {departmentAlias} from '@/lib/work/team-policy';
import type {AiMember} from '@/lib/workforce/roster';
import {useWords} from './words';

type Node={id:string;label:string;kind:'company'|'department'|'team'|'person'|'agent';person?:Person;unit?:OrgUnit;agent?:AiMember;children:Node[];count:number;also?:boolean};
type Move={person:Person;fields:Record<string,string>;from:string;to:string;what:string};
type Next={people:Person[];units:OrgUnit[]};
const fold=(value:string)=>value.trim().toLowerCase();
const count=(node:Node):number=>node.kind==='person'?1+node.children.reduce((sum,child)=>sum+count(child),0):node.children.reduce((sum,child)=>sum+count(child),0);

/** The organization as a tree: by department and team, or by who reports to whom. The same people as the list. */
export default function PeopleOrg({people,all,units,query,canOrg,onOpen,onChanged,agents=[]}:{people:Person[];all:Person[];units:OrgUnit[];query:string;canOrg:boolean;onOpen:(person:Person)=>void;onChanged:(next:Next)=>void;agents?:AiMember[]}){
 const t=useWords();
 const [mode,setMode]=useState<'department'|'reporting'>('department'),[layout,setLayout]=useState<'vertical'|'horizontal'>('vertical'),[zoom,setZoom]=useState(1);
 const [closed,setClosed]=useState<Set<string>>(new Set()),[move,setMove]=useState<Move|null>(null),[naming,setNaming]=useState<{unit?:OrgUnit;parent?:OrgUnit;kind:'department'|'team'}|null>(null),[name,setName]=useState(''),[busy,setBusy]=useState(false),[over,setOver]=useState('');
 const frame=useRef<HTMLDivElement>(null),chart=useRef<HTMLDivElement>(null),drag=useRef<Person|null>(null);
 const hits=useMemo(()=>new Set(people.map(person=>person.email||person.teamId||person.name)),[people]);
 const narrowed=people.length!==all.length||!!query.trim();
 const keyOf=(person:Person)=>person.email||person.teamId||person.name;
 const tree=useMemo(()=>{
  const personNode=(person:Person,children:Node[]=[]):Node=>({id:'p:'+keyOf(person),label:shownName(person),kind:'person',person,children,count:0});
  let root:Node;
  if(mode==='reporting'){
   const known=new Set(all.map(person=>person.email).filter(Boolean)),reports=new Map<string,Person[]>();
   for(const person of all)if(person.manager&&known.has(person.manager)&&person.manager!==person.email){if(!reports.has(person.manager))reports.set(person.manager,[]);reports.get(person.manager)!.push(person);}
   const seen=new Set<string>(),build=(person:Person):Node=>{seen.add(keyOf(person));return personNode(person,(reports.get(person.email)||[]).filter(child=>!seen.has(keyOf(child))).map(build));};
   const tops=all.filter(person=>!person.manager||!known.has(person.manager)||person.manager===person.email);
   const led=tops.filter(person=>reports.has(person.email)).map(build),alone=tops.filter(person=>!reports.has(person.email)).map(person=>personNode(person));
   root={id:'root',label:'Local Alike',kind:'company',children:[...led,...(alone.length?[{id:'t:none',label:'No reporting line set',kind:'team' as const,children:alone,count:0}]:[])],count:0};
  }else{
   const names=departmentNames(units,all);
   const departments=names.map(label=>{
    const unit=units.find(item=>item.kind==='department'&&!item.archived&&fold(item.name)===fold(label)),members=all.filter(person=>fold(person.department)===fold(label)),also=all.filter(person=>fold(person.department)!==fold(label)&&(person.otherDepartments||[]).some(item=>fold(item)===fold(label)));
    const teamNames=[...units.filter(item=>item.kind==='team'&&!item.archived&&item.parent===unit?.id).sort((a,b)=>a.sort-b.sort).map(item=>item.name)];
    for(const person of members)if(person.team&&!teamNames.some(item=>fold(item)===fold(person.team)))teamNames.push(person.team);
    const teams=teamNames.map(team=>({id:'t:'+label+'/'+team,label:team,kind:'team' as const,unit:units.find(item=>item.kind==='team'&&item.parent===unit?.id&&fold(item.name)===fold(team)),children:members.filter(person=>fold(person.team)===fold(team)).map(person=>personNode(person)),count:0}));
    // AI members are a sub-group of the department they work for, from the same department list.
    const ai=agents.filter(agent=>fold(agent.departmentLabel)===fold(label)||departmentAlias(label)===agent.department);
    const aiGroup=ai.length?[{id:'ai:'+label,label:'AI members',kind:'team' as const,children:ai.map(agent=>({id:'a:'+agent.id,label:agent.name,kind:'agent' as const,agent,children:[],count:0})),count:0}]:[];
    return {id:'d:'+label,label,kind:'department' as const,unit,children:[...members.filter(person=>!person.team).map(person=>personNode(person)),...also.map(person=>({...personNode(person),id:'p:'+keyOf(person)+'@'+label,also:true})),...teams,...aiGroup],count:0};
   });
   const loose=all.filter(person=>!departmentsOf(person).length);
   root={id:'root',label:'Local Alike',kind:'company',children:[...departments,...(loose.length?[{id:'d:',label:unassigned,kind:'department' as const,children:loose.map(person=>personNode(person)),count:0}]:[])],count:0};
  }
  const tally=(node:Node)=>{node.children.forEach(tally);node.count=count(node);};tally(root);root.count=all.length;// one person in several departments still counts once
  return root;
 },[all,units,mode,agents]);// eslint-disable-line react-hooks/exhaustive-deps
 const holds=(node:Node):boolean=>node.kind==='person'&&hits.has(keyOf(node.person!))||node.children.some(holds);
 const groups=useMemo(()=>{const out:string[]=[];const walk=(node:Node)=>{if(node.children.length&&node.id!=='root')out.push(node.id);node.children.forEach(walk);};walk(tree);return out;},[tree]);
 const fit=()=>{const box=frame.current,inner=chart.current;if(!box||!inner)return;setZoom(Math.max(.4,Math.min(1,(box.clientWidth-8)/inner.scrollWidth)));};
 useEffect(()=>{if(layout==='horizontal')requestAnimationFrame(fit);else setZoom(1);},[layout,mode]);// eslint-disable-line react-hooks/exhaustive-deps

 async function post(body:Record<string,unknown>,done:string){
  if(busy)return false;setBusy(true);
  try{const response=await fetch('/api/people',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),data=await response.json() as Next&{error?:string};if(!response.ok)throw Error(data.error||'Could not save.');onChanged({people:data.people,units:data.units});toast.success(done);return true;}
  catch(error){toast.error(error instanceof Error?error.message:'Could not save.');return false;}finally{setBusy(false);}
 }
 const managerOf=useMemo(()=>Object.fromEntries(all.map(person=>[person.email,person.manager])),[all]);
 function propose(person:Person,target:Node){
  if(!canOrg||!person.email)return;
  if(mode==='reporting'){
   const manager=target.kind==='person'?target.person!.email:'';
   if(target.kind!=='person'&&target.id!=='t:none'&&target.id!=='root'||manager===person.email||manager===person.manager)return;
   if(manager&&reportingLoop(managerOf,person.email,manager)){toast.error(shownName(target.person!)+' already reports to '+shownName(person)+'. That would make a loop.');return;}
   setMove({person,fields:{manager},from:person.manager?shownName(all.find(item=>item.email===person.manager)||{displayName:'',name:person.manager,email:person.manager}):'No manager',to:manager?shownName(target.person!):'No manager',what:'Reporting manager'});
  }else{
   if(target.kind!=='department'&&target.kind!=='team')return;
   const department=target.kind==='team'?target.id.slice(2).split('/')[0]:target.id.slice(2),team=target.kind==='team'?target.label:'';
   if(fold(person.department)===fold(department)&&fold(person.team)===fold(team))return;
   setMove({person,fields:{department,team},from:[person.department||unassigned,person.team].filter(Boolean).join(' › '),to:[department||unassigned,team].filter(Boolean).join(' › '),what:'Department'});
  }
 }
 const siblings=(unit:OrgUnit)=>units.filter(item=>item.kind===unit.kind&&item.parent===unit.parent&&!item.archived).sort((a,b)=>a.sort-b.sort);
 function shift(unit:OrgUnit,by:number){const list=siblings(unit),at=list.findIndex(item=>item.id===unit.id),to=at+by;if(to<0||to>=list.length)return;const ids=list.map(item=>item.id);[ids[at],ids[to]]=[ids[to],ids[at]];void post({action:'order',ids},'Order saved');}
 const targets=useMemo(()=>{const out:Node[]=[];const walk=(node:Node)=>{if(mode==='department'?node.kind==='department'||node.kind==='team':node.kind==='person')out.push(node);node.children.forEach(walk);};walk(tree);return out;},[tree,mode]);

 const draw=(node:Node,depth:number):React.ReactNode=>{
  if(narrowed&&node.id!=='root'&&!holds(node))return null;
  const open=narrowed||!closed.has(node.id),person=node.person,hit=!!person&&narrowed&&hits.has(keyOf(person));
  const droppable=canOrg&&!node.id.startsWith('ai:')&&(mode==='department'?node.kind==='department'||node.kind==='team':node.kind==='person'||node.id==='t:none');
  const toggle=node.children.length>0&&node.id!=='root'&&<button type="button" className="org-toggle" aria-expanded={open} aria-label={(open?'Collapse ':'Expand ')+node.label} onClick={()=>setClosed(now=>{const next=new Set(now);if(next.has(node.id))next.delete(node.id);else next.add(node.id);return next;})}><ChevronDown size={14}/></button>;
  return <li key={node.id} className={'org-node org-'+node.kind+(open?'':' shut')} role="treeitem" aria-expanded={node.children.length?open:undefined} aria-selected={false} aria-level={depth+1}>
   <div className={'org-card'+(hit?' hit':'')+(over===node.id?' over':'')} onDragOver={droppable?event=>{event.preventDefault();setOver(node.id);}:undefined} onDragLeave={droppable?()=>setOver(now=>now===node.id?'':now):undefined} onDrop={droppable?event=>{event.preventDefault();setOver('');if(drag.current)propose(drag.current,node);drag.current=null;}:undefined}>
    {toggle}
    {person?<button type="button" className="org-who" draggable={canOrg&&!!person.email} onDragStart={event=>{drag.current=person;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',person.email);}} onDragEnd={()=>{drag.current=null;setOver('');}} onClick={()=>onOpen(person)}><PersonAvatar person={person} size={30}/><span><strong>{node.label}</strong><small>{node.also?'Also in this department · main: '+(person.department||unassigned)+(person.position?' · '+person.position:''):person.position||'No position set'}{mode==='department'&&person.manager?' · reports to '+shownName(all.find(item=>item.email===person.manager)||{displayName:'',name:person.manager,email:person.manager}):''}</small></span></button>
    :node.agent?<a className="org-who org-agent" href={'/ai-workforce?agent='+node.agent.id} title={'Open '+node.agent.name+' in AI Office: supervision, department and work'}><AgentCharacter profile={node.agent.id} size={30}/><span><strong>{node.label}<em className="org-ai-tag">AI</em></strong><small>{node.agent.role}{' · '}{node.agent.owner?'Supervised by '+shownName(all.find(item=>item.email===node.agent!.owner)||{displayName:'',name:node.agent.owner,email:node.agent.owner}):'Supervisor not set'}</small></span></a>
    :<span className="org-group"><strong>{node.label}</strong><small>{node.id.startsWith('ai:')?node.children.length+' AI '+(node.children.length===1?'member':'members'):node.count+' '+(node.count===1?'person':'people')}</small></span>}
    {canOrg&&(person?.email||node.unit||node.kind==='department'&&node.id!=='d:')&&<DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="people-icon" aria-label={'Actions for '+node.label}><MoreHorizontal size={16}/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="org-menu">
     {person?<>{targets.filter(target=>target.id!==node.id).slice(0,40).map(target=><DropdownMenuItem key={target.id} onSelect={()=>propose(person,target)}>{mode==='department'?'Move to '+(target.kind==='team'?target.id.slice(2).replace('/',' › '):target.label||unassigned):'Report to '+target.label}</DropdownMenuItem>)}{mode==='reporting'&&person.manager&&<><DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>propose(person,{id:'t:none',label:'',kind:'team',children:[],count:0})}>Clear reporting manager</DropdownMenuItem></>}</>
     :node.unit?<><DropdownMenuItem onSelect={()=>{setName(node.unit!.name);setNaming({unit:node.unit,kind:node.unit!.kind});}}>{t('Rename')}</DropdownMenuItem>{node.kind==='department'&&<DropdownMenuItem onSelect={()=>{setName('');setNaming({parent:node.unit,kind:'team'});}}>{t('Add team')}</DropdownMenuItem>}<DropdownMenuItem onSelect={()=>shift(node.unit!,-1)}>{t('Move up')}</DropdownMenuItem><DropdownMenuItem onSelect={()=>shift(node.unit!,1)}>{t('Move down')}</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem disabled={node.count>0} onSelect={()=>void post({action:'unit',unit:{id:node.unit!.id,archived:true}},'Archived')}>{t('Archive')}{node.count>0?' (move its people first)':''}</DropdownMenuItem></>
     :<DropdownMenuItem onSelect={()=>void post({action:'unit',unit:{name:node.label,kind:'department'}},'Department saved')}>Make this an editable department</DropdownMenuItem>}
    </DropdownMenuContent></DropdownMenu>}
   </div>
   {open&&node.children.length>0&&<ul role="group">{node.children.map(child=>draw(child,depth+1))}</ul>}
  </li>;
 };
 return <section className="people-org">
  <div className="org-tools">
   <div className="people-view" role="group" aria-label="Structure"><button type="button" aria-pressed={mode==='department'} onClick={()=>setMode('department')}>{t('By department')}</button><button type="button" aria-pressed={mode==='reporting'} onClick={()=>setMode('reporting')}>{t('By reporting line')}</button></div>
   <div className="people-view" role="group" aria-label="Layout"><button type="button" aria-pressed={layout==='vertical'} onClick={()=>setLayout('vertical')}>{t('Vertical')}</button><button type="button" aria-pressed={layout==='horizontal'} onClick={()=>setLayout('horizontal')}>{t('Horizontal')}</button></div>
   <Button variant="outline" size="sm" onClick={()=>setClosed(closed.size?new Set():new Set(groups))}>{closed.size?t('Expand all'):t('Collapse all')}</Button>
   <div className="org-zoom" role="group" aria-label={t('Zoom')}><button type="button" className="people-icon" aria-label="Zoom out" onClick={()=>setZoom(now=>Math.max(.4,+(now-.1).toFixed(2)))}><Minus size={15}/></button><output>{Math.round(zoom*100)}%</output><button type="button" className="people-icon" aria-label="Zoom in" onClick={()=>setZoom(now=>Math.min(1.5,+(now+.1).toFixed(2)))}><Plus size={15}/></button><Button variant="outline" size="sm" onClick={fit}>{t('Fit')}</Button></div>
   {canOrg&&mode==='department'&&<Button size="sm" variant="outline" onClick={()=>{setName('');setNaming({kind:'department'});}}><Plus/>{t('Add department')}</Button>}
  </div>
  {canOrg&&<p className="people-note">Drag a person onto a {mode==='department'?'department or team':'manager'}, or use the ⋯ menu on their card. Every move asks you to confirm, and never changes page access or projects.</p>}
  <div className="org-frame" ref={frame}><div className={'org-chart '+layout} ref={chart} style={{zoom}}><ul role="tree" aria-label="Organization">{draw(tree,0)}</ul></div></div>
  {move&&<Dialog open onOpenChange={open=>{if(!open)setMove(null);}}><DialogContent className="people-confirm"><DialogHeader><DialogTitle>{t('Confirm move')}</DialogTitle><DialogDescription>{shownName(move.person)}</DialogDescription></DialogHeader>
   <dl className="people-facts"><div><dt>{move.what} — {t('Before')}</dt><dd>{move.from}</dd></div><div><dt>{move.what} — {t('After')}</dt><dd>{move.to}</dd></div></dl>
   <p className="people-note">Page access, project memberships and assigned work stay exactly as they are. The change is recorded in this person's history.</p>
   <DialogFooter><Button variant="outline" onClick={()=>setMove(null)}>{t('Cancel')}</Button><Button disabled={busy} onClick={()=>void post({action:'organization',email:move.person.email,fields:move.fields},'Moved').then(ok=>{if(ok)setMove(null);})}>{t('Confirm move')}</Button></DialogFooter></DialogContent></Dialog>}
  {naming&&<Dialog open onOpenChange={open=>{if(!open)setNaming(null);}}><DialogContent className="people-confirm"><DialogHeader><DialogTitle>{naming.unit?t('Rename'):naming.kind==='team'?t('Add team'):t('Add department')}</DialogTitle><DialogDescription>{naming.unit?'People in it keep their place under the new name.':naming.parent?'A team inside '+naming.parent.name+'.':'A department directly under the company.'}</DialogDescription></DialogHeader>
   <form onSubmit={event=>{event.preventDefault();if(!name.trim())return;void post({action:'unit',unit:naming.unit?{id:naming.unit.id,name}:{name,kind:naming.kind,parent:naming.parent?.id||''}},'Saved').then(ok=>{if(ok)setNaming(null);});}}><label className="people-field"><span>{t('Name')}</span><Input autoFocus value={name} maxLength={60} onChange={event=>setName(event.target.value)}/></label>
   <DialogFooter><Button type="button" variant="outline" onClick={()=>setNaming(null)}>{t('Cancel')}</Button><Button type="submit" disabled={busy||!name.trim()}>{t('Save changes')}</Button></DialogFooter></form></DialogContent></Dialog>}
 </section>;
}
