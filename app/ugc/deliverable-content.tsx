'use client';
import { askConfirm } from '@/components/ui/ask';
import {useState,useSyncExternalStore} from 'react';
import {Button} from '@/components/ui/button';
import {useIntegration} from './use-integration';
import {useStudio} from '@/app/studio/use-studio';
import {enqueueSave,queueSubscribe,queueSnapshot,queueServerSnapshot} from '@/lib/save-queue';
import {value} from '@/lib/studio/model';
import RecordEditor,{type EditTarget} from '@/app/studio/record-editor';
export default function DeliverableContent({id}:{id:string}){
 const {data:index,error}=useIntegration(),{data,refresh}=useStudio('/api/studio',true);
 const [target,setTarget]=useState<EditTarget|null>(null),[linking,setLinking]=useState(false),[query,setQuery]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const jobs=useSyncExternalStore(queueSubscribe,queueSnapshot,queueServerSnapshot);
 const deliverable=index?.deliverables.find(d=>d.id===id),linked=index?.content.filter(c=>c.deliverableId===id||c.id===deliverable?.contentId)||[];
 const pending=jobs.some(j=>j.url==='/api/ugc/relationships'&&j.payload.deliverableId===id&&!['saved','stopped'].includes(j.state));
 const enabled=index?.capabilities.deliverableLinks&&deliverable?.quantity===1&&!pending;
 const collaboration=index?.collaborations.find(c=>c.id===deliverable?.collaborationId);
 const options=index?.content.filter(c=>!c.deliverableId&&(!collaboration?.projectId||c.projectId===collaboration.projectId)&&(!query||[c.title,c.id,c.platform].join(' ').toLowerCase().includes(query.toLowerCase())))||[];
 async function change(contentId:string,intent:'link'|'unlink'){
  const table=data?.tables.Planner,row=table?.rows.find(r=>r.id===contentId),item=index?.content.find(c=>c.id===contentId);
  if(!enabled||!deliverable||!table||!row||!item)return;
  if(!await askConfirm(intent==='link'?'Link this deliverable and content on both records? The deliverable creator will be included.':'Remove the link from both records? Creator IDs, submissions, metrics and history will stay.',intent==='link'?'Link both':'Remove link',intent!=='link'))return;
  setBusy(true);setMessage('');try{
   await enqueueSave({url:'/api/ugc/relationships',payload:{requestId:crypto.randomUUID(),intent,contentId,deliverableId:id,expectedCreatorIds:value(table,row,'Creator IDs'),expectedContentDeliverable:value(table,row,'UGC Deliverable ID'),expectedDeliverableContent:deliverable.contentId},label:(intent==='link'?'Link deliverable to ':'Unlink deliverable from ')+item.title,entity:'Planner:'+contentId,href:'/studio?item='+encodeURIComponent('Planner:'+contentId)});
   setMessage('Queued. You can continue; Notifications shows confirmation or recovery.');setLinking(false);
  }catch(e){setMessage(e instanceof Error?e.message:'Relationship could not be queued.');}finally{setBusy(false);}
 }
 return <div className="ugc-wide">{error&&<p className="ugc-info">{error}</p>}{linked.map(c=><div className="ugc-recent" key={c.id}><span><strong>{c.title}</strong><small>{c.status} · {c.platform} · {c.date||'Unscheduled'}</small>{c.warnings.map(w=><small key={w}>{w}</small>)}</span><Button type="button" variant="outline" disabled={!data?.tables.Planner?.rows.some(r=>r.id===c.id)} onClick={()=>{const record=data?.tables.Planner?.rows.find(r=>r.id===c.id);if(record)setTarget({source:'Planner',record});}}>Open content</Button>{enabled&&<Button type="button" variant="ghost" disabled={busy} onClick={()=>void change(c.id,'unlink')}>Unlink</Button>}</div>)}{!linked.length&&<p className="ugc-info">No linked Studio content.</p>}{enabled&&!linked.length&&<Button type="button" variant="outline" onClick={()=>setLinking(!linking)}>Link existing content</Button>}{linking&&enabled&&<div className="ugc-action-panel"><input aria-label="Search content for deliverable" placeholder="Search content…" value={query} onChange={e=>setQuery(e.target.value)}/>{options.slice(0,30).map(c=><div className="ugc-recent" key={c.id}><span>{c.title}<small>{c.platform} · {c.date||'Unscheduled'}</small></span><Button type="button" variant="outline" disabled={busy} onClick={()=>void change(c.id,'link')}>Link</Button></div>)}{!options.length&&<p>No available content matches.</p>}</div>}<p className="ugc-info">{pending?'A relationship save needs confirmation. Check Notifications and retry the same request if needed.':deliverable&&deliverable.quantity!==1?'Separate scheduling needs a reviewed quantity split.':index?.capabilities.generation?'Preview missing content and follow-up tasks in this collaboration’s Deliverables tab.':index?.capabilities.deliverableLinks?'Links save on both records. Task generation also requires task edit access.':index?.relationshipIssue||'Linking is unavailable until the content and deliverable connection passes verification.'}</p>{message&&<p role="status" className="ugc-info">{message}</p>}{target&&data&&<RecordEditor contentWorkspace target={target} data={data} onClose={()=>setTarget(null)} onSaved={refresh} onOpen={setTarget}/>}</div>;
}
