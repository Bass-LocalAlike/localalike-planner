'use client';
import {useState} from 'react';
import {RefreshCw,CheckCircle2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {canEdit,type PermissionMap} from '@/lib/page-permissions';
import {CATEGORIES,type Category} from '@/lib/studio/model';
import RecordTypeChoices,{creationTarget} from './record-type-choices';
import RecordEditor,{type EditTarget} from './record-editor';
import {useStudio} from './use-studio';
function Creation({target,onClose,onSaved}:{target:EditTarget;onClose:()=>void;onSaved:()=>void}){
 const {data,loading,error,refresh}=useStudio(`/api/studio?mode=assign&source=${target.source}`);
 return <>{loading&&!data&&<p className="studio-filter-notice"><RefreshCw className="studio-spin"/>Preparing your form…</p>}{error&&<div role="alert" className="studio-error">{error}<Button variant="outline" onClick={()=>void refresh()}>Try again</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>}{data&&<RecordEditor target={target} data={data} onClose={onClose} onSaved={async()=>{onSaved();}} onOpen={()=>{}} recommendTasks={false} externalAssignment/>}</>;
}
export default function AssignPage({permissions}:{permissions:PermissionMap}){
 const [target,setTarget]=useState<EditTarget|null>(null),[saved,setSaved]=useState(false);
 const assignAllowed=canEdit(permissions,'marketing.assign');
 const allowed=CATEGORIES.filter(type=>type!=='Tasks'&&assignAllowed?true:type==='Content'?canEdit(permissions,'marketing.content_studio'):type==='Tasks'?canEdit(permissions,'marketing.tasks'):type==='Exhibitions'?canEdit(permissions,'marketing.exhibitions'):type==='Join-Tour'?canEdit(permissions,'marketing.join_tour')||canEdit(permissions,'marketing.projects'):canEdit(permissions,'marketing.projects'));
 return <section className="studio-page studio-assign-page"><section className="studio-assign-panel"><span className="eyebrow">Assign to Marketing</span><h2>Create a new record</h2><p>Choose what you want the marketing team to work on.</p>{saved&&<p className="studio-creation-success"><CheckCircle2/>Your record was saved.</p>}<RecordTypeChoices allowed={allowed} onSelect={(type:Category)=>{setSaved(false);setTarget(creationTarget(type));}}/>{!allowed.length&&<p>Your account does not have permission to create records. Please contact the site owner.</p>}{target&&<Creation key={target.source+(target.defaults?.['Project Type']||'')} target={target} onClose={()=>setTarget(null)} onSaved={()=>setSaved(true)}/>}</section></section>;
}
