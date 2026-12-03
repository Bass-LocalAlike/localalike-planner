import {validateBrief,type AgentBrief} from './brief';
import {validRuntime,validMeeting,finishSession,type RuntimeSession,type MeetingRecord,type ActivityReceipt} from './activity';
export const PROFILES = [
 {id:'coordinator',name:'Team Coordinator',responsibility:'Coordinate data requests, follow-ups, deadlines and handoffs across teams.',deliverables:'Requests with a named data owner and deadline; received and verified evidence; one concise briefing for Bass.',boundary:'Coordinate through planner tasks and in-site notifications. Receive Local Alike work from bass@localalike.com; do not send email or activate other agents.'},
 {id:'social',name:'Content & Social Media Manager',responsibility:'Plan content, write captions and manage approved Facebook/Instagram publishing.',deliverables:'Finished copy and publishing packages, correct-account checks and confirmed live post links.',boundary:'Publish only within the owner’s standing rules; at most two distinct daily items at separate times; a third needs explicit approval.'},
 {id:'quality',name:'Quality & Consistency Checker',responsibility:'Review content, plans, customer journeys and team outputs against the approved scope and CI.',deliverables:'An evidence-based pass, corrections or blocker report with CI and reviewed-asset references.',boundary:'P’A owns creative production. AI review does not replace human approval or authorize publishing.'},
 {id:'research',name:'Research & Strategy Analyst',responsibility:'Research audiences, competitors, destination facts and campaign opportunities.',deliverables:'Sourced findings, dates, confidence and practical recommendations.',boundary:'Distinguish verified facts from assumptions; request missing business data through the Coordinator.'},
 {id:'ads',name:'Ads & Performance Manager',responsibility:'Prepare campaign plans, tracking checks, performance reports and budget recommendations.',deliverables:'Reviewable ad proposals and evidence-based performance recommendations.',boundary:'No ad launch, boost, spend, budget increase or account changes without explicit owner approval. No paid AI APIs or credits.'},
 {id:'join_tour',name:'Join-tour Manager',responsibility:'Review verified bookings, departure readiness and promotion priorities for assigned tours.',deliverables:'Source-linked programme/departure counts, readiness checks and unresolved booking issues.',boundary:'Read authorised Squarespace orders only; reconcile seats, payment/refunds and offline bookings. No order edits or customer contact. Saved scope and on/off control govern execution.'},
 {id:'marketing_project',name:'Marketing Project Manager',responsibility:'Set up assigned projects and reconcile progress from authoritative team files.',deliverables:'Source-linked plans, milestones, dependencies, KPI risks and meaningful site updates.',boundary:'Verify source changes against acceptance criteria; do not infer completion from a file edit. Material scope, budget and timeline changes need owner approval. Saved scope and on/off control govern execution.'},
 {id:'fund_outreach',name:'Marketing Fund Outreach',responsibility:'Qualify funding opportunities and coordinate an approved funding lifecycle with Nova, Sage and Ari.',deliverables:'Weekly sourced opportunity reviews and evidence-backed funding/project handoffs and follow-up.',boundary:'Weekly cadence follows the saved charter. External outreach, applications and commitments need specific owner approval; no money movement. Saved scope and on/off control govern execution.'},
 {id:'proposal_fund',name:'Proposal and Fund Manager',responsibility:'Prepare approved proposals, application packages and funded-project reporting with Theo and Nova.',deliverables:'Versioned drafts, requirements checklists, evidence packs, reporting deadlines and site updates.',boundary:'No external outreach, submission, signatures, commitments or money movement without specific owner approval. A draft is not an award, receipt or accepted report. Saved scope and on/off control govern execution.'},
] as const;
export const LEGACY_VIDEO = {id:'video',name:'Video Editor · retained history',responsibility:'Previous assignments are retained for reference.',deliverables:'Creative production now belongs to P’A.',boundary:'This legacy AI role accepts no new assignments.'} as const;
export type ProfileId=(typeof PROFILES)[number]['id']|'video';
export function profileInfo(id:ProfileId){return PROFILES.find(p=>p.id===id)||LEGACY_VIDEO;}
export function isProfileId(id:unknown):id is ProfileId{return id==='video'||PROFILES.some(p=>p.id===id);}
export type DataRequest={department:string;recipient:string;stage:'requested'|'received'|'verified';evidenceUrl?:string;lastFollowupAt?:string;email?:{status:'sent'|'unknown';sentCount:number;messageId?:string;threadId?:string;lastSentAt?:string;to?:string;from?:string}};
export type QualityDecision='pass'|'changes_requested'|'blocked';
export type State='queued'|'working'|'blocked'|'review'|'revision'|'approved';
export type Event={brief?:AgentBrief;at:string;actor:string;action:string;text:string;requestId?:string;requestHash?:string;questionRef?:string;emailReceipt?:{messageId:string;threadId:string;kind:string}};
export type Assignment={conversationRootId?:string;activity?:RuntimeSession;activityReceipts?:ActivityReceipt[];meeting?:MeetingRecord;version:1;profile:ProfileId;state:State;purpose?:'definition_review';agentControls?:Partial<Record<ProfileId,boolean>>;events:Event[];deliverable?:{brief?:AgentBrief;text:string;url:string;at:string;actor:string};request?:DataRequest;ciSourceUrl?:string;qualityReview?:{decision:QualityDecision;assetUrl:string;at:string;actor:string};};
const PREFIX='[AI-WORKFORCE:v1]\n';
export function decode(raw:string):Assignment|null {
 if(!raw.startsWith(PREFIX))return null;
 try{const data=JSON.parse(raw.slice(PREFIX.length)) as Assignment;
 if(data.version!==1||!isProfileId(data.profile)||!['queued','working','blocked','review','revision','approved'].includes(data.state)||!Array.isArray(data.events)||!data.events.every(e=>typeof e.at==='string'&&typeof e.actor==='string'&&typeof e.action==='string'&&typeof e.text==='string'))return null;
 if(data.agentControls&&(!Object.entries(data.agentControls).every(([key,v])=>isProfileId(key)&&typeof v==='boolean')))return null;
 if(data.activity&&!validRuntime(data.activity))return null;
 if(data.meeting&&(!validMeeting(data.meeting)||data.meeting.participants.some(id=>!PROFILES.some(p=>p.id===id))))return null;
 if(data.activityReceipts&&(!Array.isArray(data.activityReceipts)||data.activityReceipts.length>16||data.activityReceipts.some(r=>typeof r.requestId!=='string'||typeof r.requestHash!=='string'||typeof r.actor!=='string')))return null;
 if(data.conversationRootId&&(typeof data.conversationRootId!=='string'||!/^T[0-9]+$/.test(data.conversationRootId)))return null;
 if(data.purpose&&data.purpose!=='definition_review')return null;
 if(data.request){if(data.profile!=='coordinator'||typeof data.request.department!=='string'||typeof data.request.recipient!=='string'||!['requested','received','verified'].includes(data.request.stage))return null;if(data.request.evidenceUrl)data.request.evidenceUrl=safeUrl(data.request.evidenceUrl);if(data.request.email&&(!['sent','unknown'].includes(data.request.email.status)||!Number.isInteger(data.request.email.sentCount)||data.request.email.sentCount<0||data.request.email.sentCount>3))return null;}
 if(data.ciSourceUrl)data.ciSourceUrl=safeUrl(data.ciSourceUrl);
 if(data.qualityReview){if(data.profile!=='quality'||!['pass','changes_requested','blocked'].includes(data.qualityReview.decision))return null;data.qualityReview.assetUrl=safeUrl(data.qualityReview.assetUrl);}
 for(const event of data.events)if(event.brief)event.brief=validateBrief(event.brief);
 if(data.deliverable?.brief)data.deliverable.brief=validateBrief(data.deliverable.brief);
 if(data.deliverable){if(typeof data.deliverable.text!=='string'||typeof data.deliverable.actor!=='string'||typeof data.deliverable.at!=='string')return null;data.deliverable.url=safeUrl(data.deliverable.url);}
 return data;
 }catch{return null;}
}
export function encode(data:Assignment){const raw=PREFIX+JSON.stringify(data);if(raw.length>28000)throw Error('Task history is full. Keep this record and create a follow-up assignment.');return raw;}
export function text(value:unknown,max=6000){if(typeof value!=='string'||!value.trim()||value.length>max)throw Error('Enter text within the allowed length.');return value.trim();}
export function safeUrl(value:unknown){if(!value)return '';const url=new URL(text(value,2000));if(url.protocol!=='https:')throw Error('Deliverable links must use HTTPS.');return url.href;}
export function advance(current:Assignment,action:string,input:{quickReview?:unknown;text?:unknown;questionRef?:string;url?:unknown;qualityDecision?:unknown;providerMessageId?:unknown;providerThreadId?:unknown;recipientEmail?:unknown;senderEmail?:unknown;emailKind?:unknown},actor:string,at:string):Assignment{
 const next:Assignment={...current,events:[...current.events],...(current.request?{request:{...current.request,...(current.request.email?{email:{...current.request.email}}:{})}}:{})};let note='';
 if(action==='recordEmailSent'||action==='recordEmailUnknown'){
  if(current.profile!=='coordinator'||!next.request||next.request.stage!=='requested'||current.state==='approved'||current.state==='blocked')throw Error('Select an open Coordinator data request.');
  note=text(input.text,3000);
  if(action==='recordEmailUnknown'){next.request.email={...next.request.email,status:'unknown',sentCount:next.request.email?.sentCount||0};}
  else{
   const previous=next.request.email;if(!['request','followup'].includes(String(input.emailKind)))throw Error('Select request or follow-up evidence.');
   if(input.emailKind==='request'&&previous?.lastSentAt)throw Error('An initial email is already recorded.');
   if(input.emailKind==='followup'&&(!previous?.lastSentAt||Date.parse(at)-Date.parse(previous.lastSentAt)<86400000))throw Error('Follow-up requires a previous send at least one day ago.');
   if((previous?.sentCount||0)>=3)throw Error('Escalate after the initial request and two follow-ups.');
   const messageId=text(input.providerMessageId,200);if(!/^[a-zA-Z0-9_-]+$/.test(messageId))throw Error('Record the actual provider message ID.');
   if(previous?.messageId===messageId||current.events.some(e=>e.emailReceipt?.messageId===messageId))throw Error('This provider message is already recorded.');
   if(input.senderEmail!=='bass@localalike.com')throw Error('Use the connected Bass email account.');
   const to=text(input.recipientEmail,254);if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to))throw Error('A verified recipient email is required.');
   next.request.email={status:'sent',sentCount:(previous?.sentCount||0)+1,messageId,threadId:typeof input.providerThreadId==='string'?text(input.providerThreadId,200):'',lastSentAt:at,to,from:'bass@localalike.com'};
  }
 }
 else if(['followup','receive','verify'].includes(action)){
  if(current.profile!=='coordinator'||!next.request)throw Error('Select a Coordinator data request.');
  if(current.state==='approved'||current.request?.stage==='verified')throw Error('This data request is already closed or verified.');
  note=text(input.text,3000);
  if(action==='followup'){
   const last=Date.parse(next.request.lastFollowupAt||'');if(Number.isFinite(last)&&Date.parse(at)-last<86400000)throw Error('A site follow-up is already recorded within the last day.');
   next.request.lastFollowupAt=at;note='Site follow-up (no external message sent): '+note;
  }else if(action==='receive'){
   if(next.request.stage!=='requested')throw Error('Receipt is already recorded.');next.request.stage='received';
  }else{
   if(next.request.stage!=='received')throw Error('Record received data before verifying it.');const evidence=safeUrl(input.url);if(!evidence)throw Error('Verification needs an HTTPS source link.');next.request.stage='verified';next.request.evidenceUrl=evidence;
  }
 }
 else if(action==='ask'){note=text(input.text,3000);}
 else if(action==='answer'){if(!input.questionRef||!current.events.some((e,i)=>(e.action==='ask'||e.action==='message'&&/^\[(Decision needed|Coordination gap|Review needed)\]/i.test(e.text))&&(e.requestId||e.at+':'+i)===input.questionRef)||current.events.some(e=>e.action==='answer'&&e.questionRef===input.questionRef))throw Error('This question is unavailable or already answered.');note=text(input.text,3000);}
 else if(action==='summarize'){if(!current.deliverable)throw Error('A saved report is required.');const brief=validateBrief(input.quickReview);next.deliverable={...current.deliverable,brief};note='Quick review added; original report and approval state retained.';}
 else if(action==='message'){if(input.questionRef&&!current.events.some((event,i)=>(event.action==='ask'||event.action==='message'&&/^\[(Decision needed|Coordination gap|Review needed)\]/i.test(event.text))&&(event.requestId||event.at+':'+i)===input.questionRef))throw Error('The referenced question is unavailable.');note=text(input.text,3000);}
 else if(action==='start'){if(!['queued','revision','blocked'].includes(current.state))throw Error('This assignment cannot start from its current state.');next.state='working';note=text(input.text,3000);}
 else if(action==='block'){if(current.state==='approved')throw Error('Approved work cannot be blocked.');next.state='blocked';note=text(input.text,3000);}
 else if(action==='submit'){if(!['working','revision'].includes(current.state))throw Error('Record work started before returning a deliverable.');note=text(input.text,10000);const url=safeUrl(input.url);if(current.request&&current.request.stage!=='verified')throw Error('Verify the requested data before returning it as complete.');if(current.profile==='quality'&&current.purpose!=='definition_review'){if(!current.ciSourceUrl)throw Error('A current CI source is required.');if(!['pass','changes_requested','blocked'].includes(String(input.qualityDecision)))throw Error('Select the quality review outcome.');if(input.qualityDecision!=='blocked'&&!url)throw Error('Link the reviewed creative for this quality decision.');next.qualityReview={decision:input.qualityDecision as QualityDecision,assetUrl:url,at,actor};}if(current.profile==='video'&&!url)throw Error('Video work needs a playable deliverable link.');next.deliverable={text:note,url,actor,at,...(input.quickReview?{brief:validateBrief(input.quickReview)}:{})};next.state='review';}
 else if(action==='approve'||action==='revise'){if(current.state!=='review'||!current.deliverable)throw Error('A returned deliverable is required before review.');note=text(input.text,3000);next.state=action==='approve'?'approved':'revision';}
 else throw Error('Unsupported action.');
 if(['ask','block','submit','approve','revise'].includes(action)||action==='message'&&/^\[(Decision needed|Coordination gap|Review needed)\]/i.test(note))finishSession(next,at);
 next.events.push({at,actor,action,text:note,...(input.quickReview?{brief:validateBrief(input.quickReview)}:{}),...(['answer','message'].includes(action)&&input.questionRef?{questionRef:input.questionRef}:{}),...(action==='recordEmailSent'&&next.request?.email?{emailReceipt:{messageId:next.request.email.messageId!,threadId:next.request.email.threadId||'',kind:String(input.emailKind)}}:{})});return next;
}
export const STATE_LABELS:Record<State,string>={queued:'Queued · awaiting pickup',working:'Work started · recorded by member',blocked:'Blocked',review:'Deliverable awaiting approval',revision:'Revision requested',approved:'Approved'};
