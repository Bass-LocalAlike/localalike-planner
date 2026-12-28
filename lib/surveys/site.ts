/**
 * Public survey pages:
 *  /survey/s/<departure link>  group QR or shared link, anonymous
 *  /survey/i/<personal invite> one identified participant
 *  /survey/trip/<booking>      from My trips: the booking owner's own survey, or ?qr=1 for the group QR
 */
import {surveyPage,qrPage,type SurveyView} from './page';
import {instanceByToken,inviteOf,readInstance,instanceState,readTemplate,hasResponded,ensureInstance,personalInvite} from './store';
import {travellerOf,travellerTrip} from '../website/traveller';
import {htmlPolicy} from '../website/csp';
import {drawQr,qrSvg,QR_DEFAULT,QR_LOGO_PATH} from '../links/qr';
const noStore={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const show=(html:string,status=200)=>new Response(html,{status,headers:{...noStore,'Content-Security-Policy':htmlPolicy(html)}});
export async function surveySitePage(request:Request,parts:string[],url:URL,cookieLang:string|null,base:string):Promise<Response>{
 const q=url.searchParams.get('lang'),lang:'en'|'th'=q==='th'||q==='en'?q:cookieLang==='th'?'th':'en';
 const kind=parts[1],tok=(parts[2]||'').toLowerCase();
 const view:SurveyView={mode:kind==='i'?'personal':'shared',token:tok,lang,tripTitle:'',community:'',startDate:'',state:'invalid',questions:[],publicReviews:false,base};
 try{
  if(kind==='trip'){
   // Only the signed-in owner of this booking reaches it; nothing about the booking goes into the links.
   const trip=await travellerTrip(travellerOf(request),parts[2]||'');
   // A join tour or private tour is paid from its request, so My trips shows the request; its booking is the order it made.
   const o=trip?.source==='order'?{id:trip.order.id,listId:trip.order.id,tripSlug:trip.order.tripSlug,tripTitle:trip.order.tripTitle,travelDate:trip.order.travelDate,handling:trip.order.handling,payment:trip.order.payment,kind:''}
    :trip?.source==='request'&&trip.lead.order_id&&!trip.lead.kind.startsWith('cancelled-')?{id:trip.lead.order_id,listId:trip.lead.id,tripSlug:trip.lead.slug||trip.lead.kind,tripTitle:trip.lead.title,travelDate:trip.lead.day,handling:trip.handling,payment:trip.payment,kind:trip.lead.kind}:null;
   if(!o||o.handling==='cancelled'||!['paid','review'].includes(o.payment))return show(surveyPage(view),404);
   // Each flow gets its own template. A private or business tour is its own departure, never shared with another group on the same date.
   const surveyKind=o.kind==='corporate'?'corporate-csr':o.kind==='private'?'private-tour':'join-tour';
   const instance=await ensureInstance({tripSlug:surveyKind==='join-tour'?o.tripSlug:'private-'+o.id.toLowerCase(),tripTitle:o.tripTitle,startDate:o.travelDate,kind:surveyKind});
   const st=await instanceState(instance),origin=url.origin,shared=`${origin}${base}/survey/s/${instance.shareToken}`;
   if(url.searchParams.get('qr')==='1'){
    const svg=st.state==='active'?qrSvg(drawQr(shared,QR_DEFAULT),QR_LOGO_PATH,900):'';
    return show(qrPage({lang,tripTitle:instance.tripTitle,startDate:instance.startDate,state:st.state,opensOn:st.opensOn,url:shared,svg,back:`${base}/my-trips?view=booking&id=${encodeURIComponent(o.listId)}`}));
   }
   const invite=await personalInvite(instance,'order:'+o.id);
   return new Response(null,{status:303,headers:{Location:`${base}/survey/i/${invite}${lang==='th'?'?lang=th':''}`,'Cache-Control':'no-store'}});
  }
  const invite=kind==='i'?await inviteOf(tok):null;
  const instance=kind==='s'?await instanceByToken(tok):invite?await readInstance(invite.instanceId):null;
  if(instance){
   const st=await instanceState(instance),tpl=await readTemplate(instance.templateId),v=tpl?.versions.find(x=>x.version===instance.version);
   Object.assign(view,{tripTitle:instance.tripTitle,community:instance.community,startDate:instance.startDate,opensOn:st.opensOn,state:st.state,questions:(v?.questions||[]).filter(x=>!x.sensitive||tpl?.kind==='pre-trip'),publicReviews:!!v?.publicReviews});
   if(invite&&st.state==='active'&&await hasResponded(instance.id,invite.participant))view.state='done';
  }
 }catch(e){console.error('survey page failed',e instanceof Error?e.message:'unknown');}
 return show(surveyPage(view),view.state==='invalid'?404:200);
}
