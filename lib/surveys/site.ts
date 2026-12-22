/**
 * Public survey pages:
 *  /survey/s/<departure link>  group QR or shared link, anonymous
 *  /survey/i/<personal invite> one identified participant
 *  /survey/trip/<booking>      from My trips: the booking owner's own survey, or ?qr=1 for the group QR
 */
import {surveyPage,qrPage,type SurveyView} from './page';
import {instanceByToken,inviteOf,readInstance,instanceState,readTemplate,hasResponded,ensureInstance,personalInvite} from './store';
import {travellerOf,travellerTrip} from '../website/traveller';
import {drawQr,qrSvg,QR_DEFAULT,QR_LOGO_PATH} from '../links/qr';
const noStore={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
export async function surveySitePage(request:Request,parts:string[],url:URL,cookieLang:string|null,base:string):Promise<Response>{
 const q=url.searchParams.get('lang'),lang:'en'|'th'=q==='th'||q==='en'?q:cookieLang==='th'?'th':'en';
 const kind=parts[1],tok=(parts[2]||'').toLowerCase();
 const view:SurveyView={mode:kind==='i'?'personal':'shared',token:tok,lang,tripTitle:'',community:'',startDate:'',state:'invalid',questions:[],publicReviews:false,base};
 try{
  if(kind==='trip'){
   // Only the signed-in owner of this booking reaches it; nothing about the booking goes into the links.
   const trip=await travellerTrip(travellerOf(request),parts[2]||'');
   if(!trip||trip.source!=='order'||trip.order.handling==='cancelled'||!['paid','review'].includes(trip.order.payment))return new Response(surveyPage(view),{status:404,headers:noStore});
   const o=trip.order,instance=await ensureInstance({tripSlug:o.tripSlug,tripTitle:o.tripTitle,startDate:o.travelDate});
   const st=await instanceState(instance),origin=url.origin,shared=`${origin}${base}/survey/s/${instance.shareToken}`;
   if(url.searchParams.get('qr')==='1'){
    const svg=st.state==='active'?qrSvg(drawQr(shared,QR_DEFAULT),QR_LOGO_PATH,900):'';
    return new Response(qrPage({lang,tripTitle:instance.tripTitle,startDate:instance.startDate,state:st.state,opensOn:st.opensOn,url:shared,svg,back:`${base}/my-trips?view=booking&id=${encodeURIComponent(o.id)}`}),{headers:noStore});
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
 return new Response(surveyPage(view),{status:view.state==='invalid'?404:200,headers:noStore});
}
