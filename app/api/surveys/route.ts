import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole} from '@/lib/access';
import {canEditCase,surveyCaps,type SurveyCaps} from '@/lib/surveys/access';
import {SurveyError,metrics,CATEGORIES,ISSUE_CATEGORIES,INTERESTS,STANDARD,DEFAULT_ROUTING,PLACEMENTS,REVIEW_STATES} from '@/lib/surveys/model';
import {listTemplates,saveTemplate,listInstances,readInstance,ensureInstance,updateInstance,instanceState,listResponses,responseContact,listReviews,reviewHistory,decideReview,listCases,updateCase,readSettings,saveRouting,overview,eligibleParticipants} from '@/lib/surveys/store';
const headers={'Cache-Control':'no-store'};
const failure=(e:unknown)=>{if(!(e instanceof SurveyError))console.error('surveys api failed',e instanceof Error?e.message:'unknown');return NextResponse.json({error:e instanceof SurveyError?e.message:'Surveys & Insights is unavailable right now. Try again.'},{status:e instanceof SurveyError?e.status:502,headers});};
async function who(){const user=await getChatGPTUser();if(!user)throw new SurveyError('Sign in required.',401);const email=user.email.trim().toLowerCase(),can=await surveyCaps(email);if(!can.view)throw new SurveyError('Surveys & Insights is not available for your account.',403);return {email,can};}
const need=(ok:boolean,msg='This is not available for your account.')=>{if(!ok)throw new SurveyError(msg,403);};
function filterOf(p:URLSearchParams){return {from:p.get('from')||undefined,to:p.get('to')||undefined,templateId:p.get('template')||undefined,version:p.get('version')?Number(p.get('version')):undefined,tripSlug:p.get('trip')||undefined,community:p.get('community')||undefined,language:p.get('language')||undefined,source:p.get('source')||undefined,instanceId:p.get('instance')||undefined};}
/** Responses leave without participant ids, contact details or sensitive pre-trip answers. */
function shapeResponse(r:Awaited<ReturnType<typeof listResponses>>[number]){const answers=Object.fromEntries(Object.entries(r.answers).filter(([k])=>!k.startsWith('pt_')));return {...r,participant:undefined,answers};}
async function departures(can:SurveyCaps){const list=await listInstances(),responses=await listResponses();
 return Promise.all(list.map(async i=>{const st=await instanceState(i),rows=responses.filter(r=>r.instanceId===i.id);return {...i,shareToken:can.operations||can.marketing?i.shareToken:'',state:st.state,opensOn:st.opensOn,closesAfter:st.closesAfter,responses:rows.length,identified:rows.filter(r=>r.identified).length,eligible:await eligibleParticipants(i.id),average:metrics(rows).overall.average};}));}
export async function GET(request:Request){try{const {can}=await who(),p=new URL(request.url).searchParams,view=p.get('view')||'overview';
 const meta={categories:CATEGORIES,issues:ISSUE_CATEGORIES,interests:INTERESTS,standard:Object.values(STANDARD),placements:PLACEMENTS,reviewStates:REVIEW_STATES};
 if(view==='overview'){need(can.marketing);return NextResponse.json({...(await overview(filterOf(p))),can},{headers});}
 if(view==='performance'){need(can.marketing);const rows=await listResponses(filterOf(p)),groupBy=p.get('by')||'trip';
  const key=(r:typeof rows[number]):string=>groupBy==='community'?(r.community||'—'):groupBy==='template'?r.templateId+' v'+r.version:groupBy==='language'?(r.language||'—'):groupBy==='source'?(r.source||'—'):groupBy==='departure'?(r.tripTitle||'')+' · '+r.startDate:r.tripTitle||'—';
  const groups=new Map<string,typeof rows>();for(const r of rows)groups.set(key(r)||'—',[...(groups.get(key(r)||'—')||[]),r]);
  const versions=[...new Set(rows.map(r=>r.templateId+':'+r.version))];
  return NextResponse.json({metrics:metrics(rows),groups:[...groups.entries()].map(([name,list])=>({name,...metrics(list)})).sort((a,b)=>b.responses-a.responses),versions,mixed:versions.length>1,meta},{headers});}
 if(view==='responses'){need(can.marketing);return NextResponse.json({responses:(await listResponses(filterOf(p))).slice(0,1000).map(shapeResponse),templates:await listTemplates(),meta},{headers});}
 if(view==='export'){need(can.editMarketing,'Exports are for Marketing editors.');const rows=await listResponses(filterOf(p));const cols=['id','submittedAt','tripTitle','startDate','community','templateId','version','identified','language','source','overall','nps',...CATEGORIES.map(c=>'quality.'+c.id),'favorite','improve'];
  const cell=(v:unknown)=>{const s=v==null?'':String(v);return /[",\n]/.test(s)||/^[=+\-@]/.test(s)?'"'+(/^[=+\-@]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"':s;};
  const csv=[cols.join(','),...rows.map(r=>{const a=r.answers as Record<string,unknown>,q=(a.quality||{}) as Record<string,unknown>;return [r.id,r.submittedAt,r.tripTitle,r.startDate,r.community,r.templateId,r.version,r.identified?'yes':'no',r.language,r.source,a.overall,a.nps,...CATEGORIES.map(c=>q[c.id]),a.favorite,a.improve].map(cell).join(',');})].join('\n');
  return new Response('\ufeff'+csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="survey-responses.csv"','Cache-Control':'no-store'}});}
 if(view==='departures'){need(can.operations);return NextResponse.json({departures:await departures(can),templates:can.marketing?(await listTemplates()).filter(t=>t.status==='active').map(t=>({id:t.id,name:t.name,current:t.current})):[],can},{headers});}
 if(view==='cases'){const cases=await listCases({departments:can.departments||undefined});return NextResponse.json({cases,routing:(await readSettings()).routing,defaults:DEFAULT_ROUTING,meta,can},{headers});}
 if(view==='case-contact'){const id=p.get('id')||'';const c=(await listCases({departments:can.departments||undefined})).find(x=>x.id===id);if(!c)throw new SurveyError('Case not found.',404);if(!c.contactOk)throw new SurveyError('The customer did not ask to be contacted.',403);return NextResponse.json({contact:await responseContact(c.responseId)},{headers});}
 if(view==='reviews'){need(can.marketing);return NextResponse.json({reviews:await listReviews(),can,meta},{headers});}
 if(view==='review-history'){need(can.marketing);return NextResponse.json({history:await reviewHistory(p.get('id')||'')},{headers});}
 if(view==='media'){need(can.marketing);// Staff preview of private review media. Never cached, never public.
  const {env}=await import('cloudflare:workers'),{mediaRecord}=await import('@/lib/surveys/store');const rec=await mediaRecord(p.get('id')||'');if(!rec||!env.BUCKET)throw new SurveyError('File not found.',404);const obj=await env.BUCKET.get(rec.key);if(!obj)throw new SurveyError('File not found.',404);return new Response(obj.body,{headers:{'Content-Type':rec.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});}
 if(view==='templates'){need(can.marketing);return NextResponse.json({templates:await listTemplates(),meta,can},{headers});}
 throw new SurveyError('Unknown view.',404);}catch(e){return failure(e);}}

export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)throw new SurveyError('Open this action from the Back Office.',403);const {email,can}=await who();
 const raw=await request.text();if(raw.length>200000)throw new SurveyError('This change is too large.',413);const body=JSON.parse(raw||'{}') as Record<string,unknown>;
 switch(body.action){
  case 'save-template':need(can.editMarketing);return NextResponse.json({template:await saveTemplate(email,body as never)},{headers});
  case 'create-departure':{need(can.editOperations);const i=await ensureInstance({tripSlug:String(body.tripSlug||''),tripTitle:String(body.tripTitle||''),startDate:String(body.startDate||''),endDate:String(body.endDate||''),community:String(body.community||''),kind:String(body.kind||'join-tour')});return NextResponse.json({departure:i},{headers});}
  case 'update-departure':{need(can.editOperations);const i=await readInstance(String(body.id||''));if(!i)throw new SurveyError('Departure survey not found.',404);
   const change=(body.change||{}) as Record<string,unknown>;return NextResponse.json({departure:await updateInstance(email,i.id,{manual:change.manual as never,cancelled:change.cancelled as never,startDate:change.startDate as never,endDate:change.endDate as never,templateId:change.templateId as never,community:change.community as never},can.editMarketing)},{headers});}
  case 'review':need(can.editMarketing);return NextResponse.json({review:await decideReview(email,body.decision as never,can.owner)},{headers});
  case 'update-case':{const c=(await listCases({departments:can.departments||undefined})).find(x=>x.id===String((body.change as {id?:string})?.id||''));if(!c)throw new SurveyError('Case not found.',404);
   need(canEditCase(can,c.department),'Changing this case needs edit access for its department.');
   // The linked request is set only by case-request below, never taken from the caller.
   const change={...(body.change as Record<string,string>)};delete change.requestId;if(change.department&&change.department!==c.department)need(can.editMarketing,'Only Marketing can re-route a case.');
   if(change.owner!==undefined){const owner=String(change.owner).trim().toLowerCase();if(owner&&owner!==c.owner&&!await getRole(owner))throw new SurveyError('Choose an owner with a Back Office account, or leave the owner empty.');change.owner=owner;}
   return NextResponse.json({case:await updateCase(email,change as never)},{headers});}
  case 'case-request':{// Creates a request to the case's department through the existing My Requests workflow, as the signed-in staff member.
   const c=(await listCases({departments:can.departments||undefined})).find(x=>x.id===String(body.id||''));if(!c)throw new SurveyError('Case not found.',404);need(canEditCase(can,c.department),'Sending a request for this case needs edit access for its department.');if(c.requestId)throw new SurveyError('This case already has request '+c.requestId+'.',409);
   const {requestContext,requestAuthority}=await import('@/lib/assignments/request-context'),{saveRequest}=await import('@/lib/assignments/request-store');
   const context=await requestContext(email),authority=requestAuthority(context),id='REQ-'+crypto.randomUUID().replace(/-/g,'').slice(0,12).toUpperCase();
   const brief={outcome:`Resolve customer feedback ${c.id} (${c.category}, ${c.priority})`,deliverables:'Contact or fix as appropriate, then record the resolution on the feedback case in Surveys & Insights.',context:`${c.reason}. Trip: ${c.tripTitle||''} on ${c.startDate||''}. Customer contact allowed: ${c.contactOk?'yes':'no — do not contact the customer'}.`,requestedDate:c.due||''};
   let saved=await saveRequest({action:'create',id,mutationId:crypto.randomUUID(),expectedRevision:0,department:c.department,representation:{kind:'personal'},brief},authority,context) as {revision?:number;request?:{revision:number}};
   const rev=saved?.revision??saved?.request?.revision??1;saved=await saveRequest({action:'submit',id,mutationId:crypto.randomUUID(),expectedRevision:rev},authority,context) as typeof saved;
   return NextResponse.json({case:await updateCase(email,{id:c.id,expectedRevision:c.revision,requestId:id,status:c.status==='new'?'assigned':undefined})},{headers});}
  case 'save-routing':need(can.editMarketing);return NextResponse.json({routing:(await saveRouting(email,(body.routing||{}) as Record<string,string>)).routing},{headers});
 }
 throw new SurveyError('Unknown action.');}catch(e){return failure(e);}}
