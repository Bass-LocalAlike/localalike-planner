import type {PublishingStatus} from '@/lib/studio/publishing/model';

export function bangkokTime(value:number|string){
 const date=new Date(value);
 return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}).format(date)+' ICT':'Time unknown';
}
export function scheduleStatus(status?:PublishingStatus,time?:number,published?:string){
 if(status==='published')return published?'Confirmed '+bangkokTime(published):'Published';
 if(status==='failed'||status==='uncertain')return 'Check publishing';
 if(status && status!=='ready')return status==='cancelled'?'Cancelled':'Publishing';
 if(!time)return 'Not scheduled';
 return (time<Date.now()-300000?'Overdue · check activity · ':'Scheduled · ')+bangkokTime(time);
}
