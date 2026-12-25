'use client';
import type {WorkItem} from '@/lib/work/model';
import {useEffect,useState,type ReactNode} from 'react';
import {RefreshCw,Check,Globe} from 'lucide-react';
import {value,type Dataset,type Entry} from '@/lib/studio/model';
import {bangkokTime,bangkokDay,contentSignal,urgentWindow} from '@/lib/studio/content-plan';
import {contentReadiness} from '@/lib/studio/workflow';
import {destinationFor,milestone} from '@/lib/studio/publishing-schedule';
import type {EditTarget} from './record-editor';
import {RecordStatus,recordPresentation} from './record-status';

// Keep one source for calendar, list and permission-filtered workspace cards.
export function usePostCard(data:Dataset,entry:Entry,allDays=false){
 const status=recordPresentation(data,entry);
 const isPost=entry.source==='Planner';
 const tasks=isPost?contentReadiness(data,entry):null;
 return usePostDetails(entry.record,isPost?value(data.tables.Planner!,entry.record,'Platform'):'',status,!!tasks?.available&&tasks.ready,isPost,allDays,entry.start);
}

type PostInfo=NonNullable<WorkItem['postCard']>;
function usePostDetails(record:Omit<PostInfo,'platform'>,platform:string,status:ReturnType<typeof recordPresentation>,complete:boolean,isPost:boolean,allDays:boolean,day:string){
 const [now,setNow]=useState(Date.now);
 const alerts=record.plan?.alerts;
 const posts=record.plan?.posts??record.unscheduledPosts;
 const daily=posts?.filter(p=>allDays||!p.at||bangkokDay(p.at)===day).sort((a,b)=>a.at-b.at)||[];
 const signal=contentSignal(daily,complete,now);
 const channels=isPost?[...new Set(daily.length?daily.map(p=>p.channel):platform.split(',').map(s=>s.split(/[:·]/).pop()!.trim()).filter(Boolean))]:[];
 useEffect(()=>{
  const at=[...(alerts||[]).map(a=>a.at),...(posts||[]).filter(p=>p.auto&&!p.posted).flatMap(p=>[p.at-urgentWindow,p.at])].filter(at=>at>now).sort((a,b)=>a-b)[0];
  if(!at)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.min(2147483000,Math.max(0,at-Date.now()+5)));
  return()=>clearTimeout(timer);
 },[alerts,posts,now]);
 const times=daily.length?daily:channels.map(channel=>({channel,at:0}));
 const copy=(title:ReactNode,onDestination?:(id:string)=>void)=>isPost?<span className="post-copy">{title}
  {times.length>0&&<span className="post-networks">{times.map((post,index)=>{
   const {channel,at}=post,saved=daily.length?daily[index]:null,id=saved?.id||'',state=saved?milestone(saved,now,{tasksReady:complete?undefined:false}):null;
   const label=channel+(at?' · '+bangkokTime(at)+' Bangkok':'');
   const tone=state&&['done','danger','urgent','review'].includes(state.tone)?'tone-'+state.tone:undefined;
   const described=state?label+' · '+state.label:label;
   if(id&&onDestination)return <button type="button" key={index} className={tone} data-destination={id} title={described+' · open this destination'} aria-label={'Open '+described} onClick={event=>{event.stopPropagation();onDestination(id);}}><Network channel={channel}/>{at>0&&<time dateTime={new Date(at).toISOString()}>{allDays&&record.plan&&record.plan.dates.length>1?bangkokDay(at).slice(5).split('-').reverse().join('/')+' ':''}{bangkokTime(at)}</time>}</button>;
   return <span key={index} className={tone} data-destination={id||undefined} title={described} aria-label={described} role="img"><Network channel={channel}/>{at>0&&<time dateTime={new Date(at).toISOString()}>{allDays&&record.plan&&record.plan.dates.length>1?bangkokDay(at).slice(5).split('-').reverse().join('/')+' ':''}{bangkokTime(at)}</time>}</span>;
  })}</span>}
 </span>:title;
 const indicator=signal.tone?<span className={'auto-signal '+signal.tone} role="img" aria-label={'Auto-publish · '+signal.label} title={'Auto-publish · '+signal.label}>{signal.tone==='published'?<Check size={17} strokeWidth={3}/>:<RefreshCw size={17}/>}{signal.tone==='ready'?<Check size={9} strokeWidth={4}/>:['error','urgent'].includes(signal.tone)?<b>!</b>:null}</span>:<RecordStatus status={status}/>;
 return {indicator,copy,status,now,alerts,signal,daily:daily.filter(post=>post.id).map(post=>({post,state:milestone(post,now,{tasksReady:complete?undefined:false})}))};
}

function Summary({title,detail,card}:{title:string;detail:string;card:ReturnType<typeof usePostCard>}){
 return <span className="linked-post-card">
  {card.copy(<strong>{title}</strong>)}
  <span className="post-icons">{card.indicator}</span>
  <small>{detail}</small>
 </span>;
}

export function LinkedPost({entry,data}:{entry:Entry;data:Dataset}){
 const card=usePostCard(data,entry,true);
 return <Summary title={entry.title} detail={[card.status.label,entry.start].filter(Boolean).join(' · ')} card={card}/>;
}

export function FeedPost({item,detail}:{item:WorkItem;detail:string}){
 const card=usePostDetails(item.postCard||{},item.postCard?.platform||'',item.presentation||{label:item.status,tone:'normal',quiet:false},
  !!item.taskProgress?.total&&item.taskProgress.completed===item.taskProgress.total,true,true,'');
 return <Summary title={item.title} detail={detail} card={card}/>;
}

/** Where a content card opens: the destination icon that was clicked, else the earliest destination still owed that day. */
export function postTarget(entry:Entry,event?:{target:EventTarget|null}):Pick<EditTarget,'tab'|'destination'>{
 if(entry.source!=='Planner')return {};
 const picked=event?.target instanceof Element?event.target.closest<HTMLElement>('[data-destination]')?.dataset.destination:'';
 const posts=entry.record.plan?.posts??entry.record.unscheduledPosts;
 const destination=picked||(posts?.some(post=>post.at>0)?destinationFor(posts,entry.start):'');
 return destination?{tab:'Creative',destination}:{};
}

/** The same choice for a feed row that opens by link. */
export function feedHref(href:string,item:WorkItem|undefined,event?:{target:EventTarget|null}){
 const posts=item?.postCard?.plan?.posts??item?.postCard?.unscheduledPosts;
 const picked=event?.target instanceof Element?event.target.closest<HTMLElement>('[data-destination]')?.dataset.destination:'';
 const destination=picked||(posts?.some(post=>post.at>0)?destinationFor(posts):'');
 return destination&&href.startsWith('/studio?item=')?href+'&tab=Creative&dest='+encodeURIComponent(destination):href;
}

export function Network({channel}:{channel:string}){
 if(/facebook|^fb$/i.test(channel))return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1a11 11 0 0 0-1.7 21.87v-7.7H7.5V12h2.8V9.6c0-2.75 1.64-4.3 4.16-4.3l2.5.22v2.69h-1.41c-1.37 0-1.8.85-1.8 1.72V12h3.08l-.49 3.17h-2.59v7.7A11 11 0 0 0 12 1"/></svg>;
 if(/instagram|^ig$/i.test(channel))return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.6" cy="6.5" r=".6"/></svg>;
 return <Globe size={14}/>;
}
