'use client';
import {useEffect,useState} from 'react';
import {LockKeyhole,RefreshCw} from 'lucide-react';
import {entries,type Dataset} from '@/lib/studio/model';
import SharedStudioView from '@/app/sharing/shared-studio-view';
import KpiPanel from '@/app/studio/kpi-panel';
import {Button} from '@/components/ui/button';
export default function SharedProject({token}:{token:string}){
 const [data,setData]=useState<Dataset|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function refresh(){setLoading(true);setError('');try{const r=await fetch('/api/shared-project/'+encodeURIComponent(token),{cache:'no-store'}),b=await r.json() as {error?:string;data:Dataset};if(!r.ok)throw Error(b.error||'This share link is unavailable.');setData(b.data);}catch(e){setData(null);setError((e as Error).message);}finally{setLoading(false);}}
 useEffect(()=>{void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60000);return()=>clearInterval(timer);},[token]);
 const parent=data&&entries(data).find(e=>e.source==='Project'||e.source==='Exhibition');
 return <main className="shared-project-page"><header className="shared-project-brand"><img src="/brand/back-office-icon.png" alt="Local Alike Back Office"/><span>Local Alike <small>Shared workspace</small></span><span className="shared-readonly"><LockKeyhole/>Shared view</span><a href={'/signin-with-chatgpt?return_to='+encodeURIComponent('/shared/'+token)}>Sign in to edit KPIs</a><Button variant="ghost" disabled={loading} aria-label="Refresh shared activities" onClick={()=>void refresh()}><RefreshCw/></Button></header><section className="shared-project-content">{error&&<p role="alert" className="studio-error">{error}</p>}{loading&&!data&&<p role="status">Loading shared activities…</p>}{data&&<SharedStudioView dataset={data} title={parent?.title||'Shared workspace'} extra={parent&&<KpiPanel projectId={parent.record.id} shareToken={token} compact/>}/>}<footer>Live shared activities · Existing link permissions apply. Internal briefs and private contact details remain hidden.</footer></section></main>;
}
