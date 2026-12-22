/**
 * Customer surveys, feedback and public reviews: the shared, pure model.
 * Standard questions keep fixed ids, scales and definitions so results compare across trips; templates add custom
 * questions that stay separately identifiable. Nothing here talks to storage.
 */
export class SurveyError extends Error{constructor(message:string,public status=400){super(message);}}
export type Text={en:string;th:string};
export const QUESTION_TYPES=['rating5','emoji5','agree5','nps','group','single','multi','short','long','date','section'] as const;
export type QuestionType=typeof QUESTION_TYPES[number];
export type Question={id:string;type:QuestionType;text:Text;help?:Text;required?:boolean;standard?:boolean;
 /** Rating-group rows, or choice options. Row ids are part of the standard definition. */
 items?:{id:string;text:Text;applies?:string[]}[];
 /** Show only when another answer matches (e.g. a low rating). */
 when?:{question:string;below?:number;equals?:string};
 /** Operational data (dietary, medical, emergency contact): kept out of Marketing views and exports. */
 sensitive?:boolean;notApplicable?:boolean;max?:number};
export type TemplateKind='join-tour'|'private-tour'|'corporate-csr'|'community'|'product'|'event'|'campaign'|'custom'|'pre-trip';
export type TemplateVersion={version:number;questions:Question[];collectDays:number;publicReviews:boolean;createdAt:string;createdBy:string};
export type Template={id:string;name:string;kind:TemplateKind;status:'active'|'archived';master?:boolean;current:number;versions:TemplateVersion[];updatedAt:string;updatedBy:string};

const t=(en:string,th:string):Text=>({en,th});
export const SCALE5:Record<string,Text>={1:t('Very dissatisfied','ไม่พอใจมาก'),2:t('Dissatisfied','ไม่พอใจ'),3:t('Neutral','เฉย ๆ'),4:t('Satisfied','พอใจ'),5:t('Very satisfied','พอใจมาก')};
export const AGREE5:Record<string,Text>={1:t('Strongly disagree','ไม่เห็นด้วยอย่างยิ่ง'),2:t('Disagree','ไม่เห็นด้วย'),3:t('Neutral','เฉย ๆ'),4:t('Agree','เห็นด้วย'),5:t('Strongly agree','เห็นด้วยอย่างยิ่ง')};
export const RATING5:Record<string,Text>={1:t('Very poor','แย่มาก'),2:t('Poor','แย่'),3:t('Okay','พอใช้'),4:t('Good','ดี'),5:t('Excellent','ดีมาก')};

/** Experience categories. `applies` lists template kinds that ask it; routing maps each to a department. */
export const CATEGORIES=[
 {id:'booking',text:t('Booking and communication','การจองและการติดต่อสื่อสาร'),department:'sales'},
 {id:'pretrip',text:t('Trip information before departure','ข้อมูลทริปก่อนการเดินทาง'),department:'sales'},
 {id:'guide',text:t('Guide and coordination','ไกด์และการประสานงาน'),department:'operations'},
 {id:'hospitality',text:t('Community hospitality','การต้อนรับของชุมชน'),department:'projects'},
 {id:'activities',text:t('Activities and workshops','กิจกรรมและเวิร์กช็อป'),department:'projects'},
 {id:'food',text:t('Food and beverages','อาหารและเครื่องดื่ม'),department:'operations'},
 {id:'transport',text:t('Transportation','การเดินทาง'),department:'operations'},
 {id:'accommodation',text:t('Accommodation','ที่พัก'),department:'operations'},
 {id:'cleanliness',text:t('Cleanliness and comfort','ความสะอาดและความสะดวกสบาย'),department:'operations'},
 {id:'value',text:t('Value for money','ความคุ้มค่า'),department:'sales'},
] as const;
export type CategoryId=typeof CATEGORIES[number]['id'];
export const INTERESTS=[['join-tour','Another Join Tour','Join Tour ทริปอื่น'],['private','Private group experiences','ทริปส่วนตัวสำหรับกลุ่ม'],['family','Family trips','ทริปครอบครัว'],['corporate','Corporate trips','ทริปองค์กร'],['csr','CSR activities','กิจกรรม CSR'],['food','Local food and cooking experiences','อาหารท้องถิ่นและการทำอาหาร'],['workshops','Community workshops','เวิร์กช็อปกับชุมชน'],['aroi','Local Aroi products','สินค้า Local Aroi'],['alot','Local Alot souvenirs','ของที่ระลึก Local Alot'],['destinations','Other destinations','จุดหมายอื่น ๆ'],['other','Other','อื่น ๆ'],['none','Not at the moment','ยังไม่มีตอนนี้']].map(([id,en,th])=>({id,text:t(en,th)}));
export const ISSUE_CATEGORIES=[...CATEGORIES.map(c=>({id:c.id,text:c.text})),{id:'safety',text:t('Safety concern','ความปลอดภัย')},{id:'product',text:t('Product quality','คุณภาพสินค้า')},{id:'website',text:t('Website','เว็บไซต์')},{id:'other',text:t('Something else','อื่น ๆ')}];

/** The standard question bank. Ids, types and scales never change once used for reporting. */
export const STANDARD:Record<string,Question>={
 overall:{id:'overall',type:'emoji5',standard:true,required:true,text:t('How satisfied were you with your overall experience?','คุณพึงพอใจกับประสบการณ์โดยรวมมากน้อยเพียงใด')},
 quality:{id:'quality',type:'group',standard:true,notApplicable:true,text:t('How would you rate the following parts of your experience?','คุณให้คะแนนส่วนต่าง ๆ ของประสบการณ์นี้อย่างไร'),items:CATEGORIES.map(c=>({id:c.id,text:c.text}))},
 nps:{id:'nps',type:'nps',standard:true,required:true,text:t('How likely are you to recommend Local Alike to your friends or family?','คุณมีแนวโน้มจะแนะนำ Local Alike ให้เพื่อนหรือครอบครัวมากน้อยเพียงใด')},
 community:{id:'community',type:'group',standard:true,text:t('How much do you agree with the following statements?','คุณเห็นด้วยกับข้อความต่อไปนี้มากน้อยเพียงใด'),items:[
  {id:'learned',text:t('I learned something meaningful about the local community.','ฉันได้เรียนรู้สิ่งที่มีความหมายเกี่ยวกับชุมชนท้องถิ่น')},
  {id:'culture',text:t('I gained a better understanding of local culture and traditions.','ฉันเข้าใจวัฒนธรรมและประเพณีท้องถิ่นมากขึ้น')},
  {id:'welcomed',text:t('I felt welcomed by the community.','ฉันรู้สึกได้รับการต้อนรับจากชุมชน')},
  {id:'contributed',text:t('I felt my visit contributed positively to the local community.','ฉันรู้สึกว่าการมาเยือนของฉันมีส่วนช่วยชุมชนในทางที่ดี')}]},
 favorite:{id:'favorite',type:'long',standard:true,max:3000,text:t('What did you enjoy most about your experience?','คุณชอบอะไรมากที่สุดในประสบการณ์ครั้งนี้')},
 improve:{id:'improve',type:'long',standard:true,max:3000,text:t('What could we do better next time?','ครั้งหน้าเราควรปรับปรุงอะไรบ้าง')},
 lowDetail:{id:'lowDetail',type:'multi',standard:true,when:{question:'quality',below:3},text:t("We're sorry this part of your experience didn't meet your expectations. Could you tell us more?",'ขออภัยที่ส่วนนี้ของประสบการณ์ยังไม่เป็นไปตามที่คุณคาดหวัง ช่วยเล่าให้เราฟังเพิ่มเติมได้ไหม'),items:ISSUE_CATEGORIES},
 interests:{id:'interests',type:'multi',standard:true,text:t('What would you be interested in exploring with us next?','ครั้งต่อไปคุณสนใจสำรวจอะไรกับเรา'),items:INTERESTS},
 contact:{id:'contact',type:'single',standard:true,text:t('Would you like our team to contact you about your feedback?','คุณต้องการให้ทีมงานติดต่อกลับเกี่ยวกับความคิดเห็นของคุณหรือไม่'),items:[{id:'yes',text:t('Yes','ต้องการ')},{id:'no',text:t('No','ไม่ต้องการ')}]},
 // Product purchase
 productQuality:{id:'productQuality',type:'group',standard:true,notApplicable:true,text:t('How would you rate your purchase?','คุณให้คะแนนสินค้าที่ซื้ออย่างไร'),items:[{id:'quality',text:t('Product quality','คุณภาพสินค้า')},{id:'packaging',text:t('Packaging','บรรจุภัณฑ์')},{id:'value',text:t('Value for money','ความคุ้มค่า')},{id:'delivery',text:t('Delivery or pickup','การจัดส่งหรือการรับสินค้า')}]},
 buyAgain:{id:'buyAgain',type:'rating5',standard:true,text:t('How likely are you to buy this again?','คุณมีแนวโน้มจะซื้อสินค้านี้อีกมากน้อยเพียงใด')},
 // Corporate and CSR
 corporate:{id:'corporate',type:'group',standard:true,notApplicable:true,text:t('How well did the programme meet your organisation\'s needs?','โครงการนี้ตอบโจทย์องค์กรของคุณได้ดีเพียงใด'),items:[{id:'objectives',text:t('Programme objectives were achieved','บรรลุวัตถุประสงค์ของโครงการ')},{id:'engagement',text:t('Team engagement','การมีส่วนร่วมของทีม')},{id:'relevance',text:t('Activity relevance','ความเหมาะสมของกิจกรรม')},{id:'learning',text:t('Learning outcomes','ผลการเรียนรู้')},{id:'impact',text:t('Perceived community impact','ผลต่อชุมชนที่รับรู้ได้')},{id:'organisation',text:t('Overall organisation','การจัดการโดยรวม')}]},
 collaborate:{id:'collaborate',type:'rating5',standard:true,text:t('How interested is your organisation in working with us again?','องค์กรของคุณสนใจทำงานร่วมกับเราอีกมากน้อยเพียงใด')},
 // Event
 eventVisit:{id:'eventVisit',type:'rating5',standard:true,text:t('How would you rate your visit to our booth or event?','คุณให้คะแนนการเยี่ยมชมบูธหรืองานของเราอย่างไร')},
};
/** Pre-trip operational questionnaire: separate template, never part of performance reporting. */
export const PRE_TRIP:Question[]=[
 {id:'pt_dietary',type:'long',sensitive:true,text:t('Dietary requirements','ข้อจำกัดด้านอาหาร')},
 {id:'pt_allergies',type:'long',sensitive:true,text:t('Allergies','อาการแพ้')},
 {id:'pt_mobility',type:'long',sensitive:true,text:t('Mobility requirements','ความต้องการด้านการเคลื่อนไหว')},
 {id:'pt_pickup',type:'short',sensitive:true,text:t('Pickup information','ข้อมูลจุดรับ')},
 {id:'pt_emergency',type:'short',sensitive:true,text:t('Emergency contact (name and phone)','ผู้ติดต่อกรณีฉุกเฉิน (ชื่อและเบอร์โทร)')},
 {id:'pt_language',type:'single',text:t('Preferred language','ภาษาที่ต้องการ'),items:[{id:'en',text:t('English','อังกฤษ')},{id:'th',text:t('Thai','ไทย')},{id:'other',text:t('Other','อื่น ๆ')}]},
 {id:'pt_special',type:'long',sensitive:true,text:t('Special requirements','ความต้องการพิเศษ')},
 {id:'pt_photo',type:'single',text:t('May we include you in trip photos?','เราสามารถถ่ายภาพคุณระหว่างทริปได้หรือไม่'),items:[{id:'yes',text:t('Yes','ได้')},{id:'no',text:t('No','ไม่ได้')}]},
 {id:'exp_quality',type:'group',standard:true,notApplicable:true,text:t('How important is each part of the trip to you?','แต่ละส่วนของทริปสำคัญกับคุณมากน้อยเพียงใด'),items:CATEGORIES.map(c=>({id:c.id,text:c.text}))},
];
const S=(...ids:string[])=>ids.map(id=>STANDARD[id]);
const TOUR=S('overall','quality','nps','community','favorite','improve','lowDetail','interests','contact');
const qualityFor=(applies:string[]):Question=>({...STANDARD.quality,items:STANDARD.quality.items!.filter(i=>applies.includes(i.id))});
export const DEFAULT_TEMPLATES:{id:string;name:string;kind:TemplateKind;master?:boolean;questions:Question[];publicReviews:boolean}[]=[
 {id:'tpl-standard',name:'Standard Tour Survey',kind:'join-tour',master:true,questions:TOUR,publicReviews:true},
 {id:'tpl-private',name:'Private Tour',kind:'private-tour',questions:TOUR,publicReviews:true},
 {id:'tpl-corporate',name:'Corporate and CSR',kind:'corporate-csr',questions:[...S('overall','corporate','nps','community','favorite','improve','lowDetail','collaborate','contact')],publicReviews:true},
 {id:'tpl-community',name:'Community Experience',kind:'community',questions:[STANDARD.overall,qualityFor(['guide','hospitality','activities','food','value']),...S('nps','community','favorite','improve','lowDetail','interests','contact')],publicReviews:true},
 {id:'tpl-product',name:'Product Purchase',kind:'product',questions:S('overall','productQuality','buyAgain','nps','improve','contact'),publicReviews:true},
 {id:'tpl-event',name:'Event and Exhibition',kind:'event',questions:S('eventVisit','nps','interests','improve','contact'),publicReviews:false},
 {id:'tpl-campaign',name:'Campaign Research',kind:'campaign',questions:S('interests','improve'),publicReviews:false},
 {id:'tpl-custom',name:'Custom Project',kind:'custom',questions:S('overall','nps','improve'),publicReviews:false},
 {id:'tpl-pretrip',name:'Pre-trip Questionnaire',kind:'pre-trip',questions:PRE_TRIP,publicReviews:false},
];

/** A template edit may reword custom questions and reorder anything, but a standard question keeps its id, type and items. */
export function cleanQuestions(input:unknown):Question[]{
 if(!Array.isArray(input)||!input.length||input.length>60)throw new SurveyError('A survey needs between 1 and 60 questions.');
 const seen=new Set<string>(),txt=(v:unknown,label:string,need=true):Text=>{const o=(v&&typeof v==='object'?v:{}) as Record<string,unknown>,en=String(o.en??'').trim().slice(0,600),th=String(o.th??'').trim().slice(0,600);if(need&&!en)throw new SurveyError(label+' needs English text.');return {en,th};};
 return input.map((raw,index)=>{const q=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>,id=String(q.id||'');
  if(!/^[A-Za-z][\w-]{1,40}$/.test(id)||seen.has(id))throw new SurveyError('Question '+(index+1)+' needs a unique id.');seen.add(id);
  const std=STANDARD[id]||PRE_TRIP.find(p=>p.id===id);
  if(std){// Standard definition is protected: only ordering, required flag and (for groups) a subset of rows may change.
   const rows=Array.isArray(q.items)&&std.type==='group'?(q.items as {id:string}[]).map(i=>String(i?.id)).filter(i=>std.items!.some(s=>s.id===i)):undefined;
   return {...std,...(rows&&rows.length?{items:std.items!.filter(s=>rows.includes(s.id))}:{}),required:std.required||q.required===true};}
  if(id.startsWith('pt_')||/^(overall|nps|quality|community)/.test(id))throw new SurveyError('"'+id+'" is reserved for standard questions.');
  const type=String(q.type) as QuestionType;if(!QUESTION_TYPES.includes(type))throw new SurveyError('Question '+(index+1)+' has an unknown type.');
  const items=['single','multi','group'].includes(type)?(Array.isArray(q.items)?q.items:[]).slice(0,30).map((it,i)=>{const o=(it||{}) as Record<string,unknown>;return {id:/^[\w-]{1,40}$/.test(String(o.id))?String(o.id):'o'+(i+1),text:txt(o.text,'Option '+(i+1))};}):undefined;
  if(items&&items.length<(type==='group'?1:2))throw new SurveyError('Question '+(index+1)+' needs more options.');
  const when=q.when&&typeof q.when==='object'?(()=>{const w=q.when as Record<string,unknown>;return {question:String(w.question),...(w.below!==undefined?{below:Number(w.below)}:{}),...(w.equals!==undefined?{equals:String(w.equals)}:{})};})():undefined;
  return {id:id.startsWith('c_')?id:'c_'+id,type,text:txt(q.text,'Question '+(index+1),type!=='section'),...(q.help?{help:txt(q.help,'Help',false)}:{}),required:q.required===true&&type!=='section',...(items?{items}:{}),...(when?{when}:{}),...(q.sensitive===true?{sensitive:true}:{}),...(q.notApplicable===true?{notApplicable:true}:{}),...(type==='long'||type==='short'?{max:type==='long'?3000:200}:{})};
 });
}

// ---------- Activation (Bangkok time) ----------
export const bangkokDate=(ms=Date.now())=>new Date(ms+7*3600_000).toISOString().slice(0,10);
const addDays=(date:string,days:number)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
export type Availability={state:'hidden'|'active'|'closed'|'disabled';opensOn:string;closesAfter:string};
/** Open from 00:00 on the first trip day, through the final day plus the collection period. Manual overrides win; cancellation disables. */
export function availability(i:{startDate:string;endDate?:string;collectDays:number;cancelled?:boolean;manual?:'open'|'closed'|''},today=bangkokDate()):Availability{
 const end=i.endDate&&i.endDate>=i.startDate?i.endDate:i.startDate,closesAfter=addDays(end,i.collectDays);
 if(i.cancelled)return {state:'disabled',opensOn:i.startDate,closesAfter};
 if(i.manual==='closed')return {state:'closed',opensOn:i.startDate,closesAfter};
 if(i.manual==='open')return {state:'active',opensOn:i.startDate,closesAfter};
 return {state:today<i.startDate?'hidden':today>closesAfter?'closed':'active',opensOn:i.startDate,closesAfter};
}
export const instanceId=(tripSlug:string,startDate:string)=>'SVI-'+tripSlug.replace(/[^a-z0-9-]/gi,'').slice(0,60).toLowerCase()+'-'+startDate;
export const validDate=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'));

// ---------- Answers ----------
export type Answers=Record<string,unknown>;
export function visible(q:Question,answers:Answers){if(!q.when)return true;const a=answers[q.when.question];if(q.when.below!==undefined){if(typeof a==='number')return a<q.when.below;if(a&&typeof a==='object')return Object.values(a as Record<string,unknown>).some(v=>typeof v==='number'&&v<q.when!.below!);return false;}if(q.when.equals!==undefined)return a===q.when.equals||(Array.isArray(a)&&a.includes(q.when.equals));return true;}
/** Keeps only valid answers for visible questions; unanswered and Not applicable are stored as absent / 'na', never as zero. */
export function cleanAnswers(questions:Question[],input:unknown,final:boolean):Answers{
 const raw=(input&&typeof input==='object'?input:{}) as Answers,out:Answers={};
 for(const q of questions){if(q.type==='section'||!visible(q,{...raw,...out}))continue;const v=raw[q.id];
  const scale=(x:unknown,lo:number,hi:number)=>typeof x==='number'&&Number.isInteger(x)&&x>=lo&&x<=hi?x:undefined;
  let val:unknown;
  if(q.type==='nps')val=scale(v,0,10);
  else if(['rating5','emoji5','agree5'].includes(q.type))val=scale(v,1,5);
  else if(q.type==='group'){const o=(v&&typeof v==='object'?v:{}) as Record<string,unknown>,g:Record<string,number|'na'>={};for(const it of q.items||[]){const x=o[it.id];if(x==='na'&&q.notApplicable)g[it.id]='na';else{const s=scale(x,1,5);if(s!==undefined)g[it.id]=s;}}if(Object.keys(g).length)val=g;}
  else if(q.type==='single'){val=(q.items||[]).some(i=>i.id===v)?v:undefined;}
  else if(q.type==='multi'){const list=Array.isArray(v)?[...new Set(v.map(String))].filter(x=>(q.items||[]).some(i=>i.id===x)):[];if(list.length)val=list;}
  else if(q.type==='short'||q.type==='long'){const s=typeof v==='string'?v.replace(/\r\n?/g,'\n').trim().slice(0,q.max||3000):'';if(s)val=s;}
  else if(q.type==='date')val=validDate(v)?v:undefined;
  if(val!==undefined)out[q.id]=val;else if(final&&q.required)throw new SurveyError('Please answer: '+q.text.en);
 }
 return out;
}

// ---------- Metrics ----------
export type ResponseRow={id:string;instanceId:string;templateId:string;version:number;identified:boolean;participant?:string;completed:boolean;answers:Answers;submittedAt:string;language:string;source?:string;tripSlug?:string;community?:string};
export const MIN_SAMPLE=5;
export type Metrics={responses:number;completed:number;partial:number;identified:number;anonymous:number;overall:{n:number;average:number|null;csat:number|null};nps:{n:number;score:number|null;promoters:number;passives:number;detractors:number};categories:{id:string;n:number;average:number|null;na:number}[];community:{id:string;n:number;average:number|null}[];small:boolean};
const avg=(xs:number[])=>xs.length?Math.round(xs.reduce((a,b)=>a+b,0)/xs.length*100)/100:null;
const pct=(n:number,d:number)=>d?Math.round(n/d*1000)/10:null;
/** CSAT = share of valid overall answers rated 4–5. NPS = %promoters (9–10) − %detractors (0–6). Averages use valid answers only. Partial responses never count. */
export function metrics(rows:ResponseRow[]):Metrics{
 const done=rows.filter(r=>r.completed),o=done.map(r=>r.answers.overall).filter((v):v is number=>typeof v==='number'),n=done.map(r=>r.answers.nps).filter((v):v is number=>typeof v==='number');
 const promoters=n.filter(x=>x>=9).length,detractors=n.filter(x=>x<=6).length;
 const group=(qid:string,ids:readonly string[])=>ids.map(id=>{const vals=done.map(r=>(r.answers[qid] as Record<string,unknown>|undefined)?.[id]);const nums=vals.filter((v):v is number=>typeof v==='number');return {id,n:nums.length,average:avg(nums),na:vals.filter(v=>v==='na').length};});
 return {responses:done.length,completed:done.length,partial:rows.length-done.length,identified:done.filter(r=>r.identified).length,anonymous:done.filter(r=>!r.identified).length,
  overall:{n:o.length,average:avg(o),csat:pct(o.filter(x=>x>=4).length,o.length)},
  nps:{n:n.length,score:n.length?Math.round((promoters-detractors)/n.length*1000)/10:null,promoters,passives:n.length-promoters-detractors,detractors},
  categories:group('quality',CATEGORIES.map(c=>c.id)),community:group('community',['learned','culture','welcomed','contributed']).map(({id,n,average})=>({id,n,average})),small:done.length<MIN_SAMPLE};
}
/** Verified completion: distinct identified participants who completed ÷ eligible identified participants. Anonymous responses are reported apart. */
export function completionRate(rows:ResponseRow[],eligible:number){const unique=new Set(rows.filter(r=>r.completed&&r.identified&&r.participant).map(r=>r.participant));return {verified:unique.size,eligible,rate:eligible?Math.round(Math.min(unique.size,eligible)/eligible*1000)/10:null};}

// ---------- Issue rules and routing ----------
export type IssueRule={trigger:'overall-low'|'category-low'|'detractor'|'safety'|'contact'|'product';priority:'urgent'|'high'|'normal';label:string};
export const DEFAULT_ROUTING:Record<string,string>={...Object.fromEntries(CATEGORIES.map(c=>[c.id,c.department])),safety:'executive',product:'local-aroi',website:'marketing',campaign:'marketing',overall:'marketing',contact:'marketing',other:'marketing'};
export type DetectedIssue={key:string;category:string;priority:'urgent'|'high'|'normal';reason:string;department:string};
/** One issue per category per response; several low signals on the same category collapse into one case. */
export function detectIssues(answers:Answers,routing:Record<string,string>=DEFAULT_ROUTING):DetectedIssue[]{
 const out=new Map<string,DetectedIssue>(),add=(category:string,priority:DetectedIssue['priority'],reason:string)=>{const prev=out.get(category),rank={urgent:0,high:1,normal:2};if(!prev||rank[priority]<rank[prev.priority])out.set(category,{key:category,category,priority,reason:prev?prev.reason+'; '+reason:reason,department:routing[category]||'marketing'});else prev.reason+='; '+reason;};
 const overall=answers.overall,nps=answers.nps,q=(answers.quality||{}) as Record<string,unknown>,pq=(answers.productQuality||{}) as Record<string,unknown>,detail=Array.isArray(answers.lowDetail)?answers.lowDetail as string[]:[];
 if(typeof overall==='number'&&overall<=2)add('overall','high','Overall satisfaction '+overall+'/5');
 for(const [id,v] of Object.entries(q))if(typeof v==='number'&&v<=2)add(id,'normal',CATEGORIES.find(c=>c.id===id)?.text.en+' rated '+v+'/5');
 for(const [id,v] of Object.entries(pq))if(typeof v==='number'&&v<=2)add('product','normal','Product '+id+' rated '+v+'/5');
 if(typeof nps==='number'&&nps<=6&&!out.has('overall'))add('overall','normal','Recommendation '+nps+'/10');
 if(detail.includes('safety'))add('safety','urgent','Customer selected a safety concern');
 if(answers.contact==='yes')add('contact','normal','Customer asked to be contacted');
 return [...out.values()];
}

// ---------- Public reviews ----------
export const CONSENT_VERSION='2026-12-v1';
export const CONSENT_TEXT={
 review:t('I agree that Local Alike may display my submitted review on its website.','ฉันยินยอมให้ Local Alike แสดงรีวิวที่ฉันส่งบนเว็บไซต์'),
 media:t('I agree that Local Alike may display the photos and videos I selected on its website.','ฉันยินยอมให้ Local Alike แสดงรูปภาพและวิดีโอที่ฉันเลือกบนเว็บไซต์'),
 rights:t('I confirm that I have permission to share the submitted media, including permission from identifiable people where required.','ฉันยืนยันว่าฉันมีสิทธิ์แบ่งปันสื่อที่ส่ง รวมถึงได้รับอนุญาตจากบุคคลที่ปรากฏในสื่อตามที่จำเป็น'),
 rating:t('Show my star rating with the review.','แสดงคะแนนดาวของฉันพร้อมรีวิว'),
};
export const REVIEW_STATES=['pending','needs-review','approved','published','rejected','withdrawn','archived'] as const;
export type ReviewState=typeof REVIEW_STATES[number];
export const MEDIA_LIMIT=3,REVIEW_MAX=3000;
export const MEDIA_TYPES:Record<string,{kind:'image'|'video';max:number}>={'image/jpeg':{kind:'image',max:8*1024*1024},'image/png':{kind:'image',max:8*1024*1024},'image/webp':{kind:'image',max:8*1024*1024},'video/mp4':{kind:'video',max:20*1024*1024},'video/webm':{kind:'video',max:20*1024*1024}};
export type ReviewMedia={id:string;key:string;type:string;kind:'image'|'video';size:number;order:number};
export type ReviewSubmission={text:string;displayName:'first'|'nickname'|'anonymous';name:string;location:string;showRating:boolean;mediaIds:string[];consent:{review:boolean;media:boolean;rights:boolean}};
export function cleanReview(input:unknown,mediaCount:number):ReviewSubmission{
 const r=(input&&typeof input==='object'?input:{}) as Record<string,unknown>,c=(r.consent||{}) as Record<string,unknown>;
 const text=String(r.text||'').replace(/\r\n?/g,'\n').trim();if(!text)throw new SurveyError('Please write your review, or choose not to share one.');if(text.length>REVIEW_MAX)throw new SurveyError('Reviews can be up to '+REVIEW_MAX+' characters.');
 const displayName=(['first','nickname','anonymous'].includes(String(r.displayName))?r.displayName:'anonymous') as ReviewSubmission['displayName'];
 const name=displayName==='anonymous'?'':String(r.name||'').trim().replace(/[<>"]/g,'').slice(0,40);if(displayName!=='anonymous'&&!name)throw new SurveyError('Add the name to show, or choose Anonymous.');
 if(displayName!=='anonymous'&&(/@|\d{6,}/.test(name)))throw new SurveyError('Please use a first name or nickname, not an email or phone number.');
 const mediaIds=Array.isArray(r.mediaIds)?[...new Set(r.mediaIds.map(String))].slice(0,MEDIA_LIMIT):[];
 if(mediaIds.length>MEDIA_LIMIT||mediaCount>MEDIA_LIMIT)throw new SurveyError('Up to three photos or videos in total.');
 if(c.review!==true)throw new SurveyError('Please confirm that the review may be shown on the website.');
 if(mediaIds.length&&(c.media!==true||c.rights!==true))throw new SurveyError('To share photos or videos, please confirm both media statements, or remove the media.');
 return {text,displayName,name,location:String(r.location||'').trim().replace(/[<>"]/g,'').slice(0,60),showRating:r.showRating===true,mediaIds,consent:{review:true,media:mediaIds.length>0&&c.media===true,rights:mediaIds.length>0&&c.rights===true}};
}
/** A hash of everything shown publicly. Approval is tied to it, so any change needs fresh approval. */
export async function versionHash(parts:{text:string;name:string;location:string;rating:number|null;media:string[]}){const data=new TextEncoder().encode(JSON.stringify(parts));const d=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(d)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');}
export const PLACEMENTS=['trip','home','stories','community','product'] as const;
export type PublicReview={id:string;text:string;name:string;location:string;rating:number|null;tripSlug:string;tripTitle:string;community:string;media:{id:string;kind:'image'|'video'}[];featured:boolean;placements:string[];publishedAt:string};
export function publicName(r:{displayName:string;name:string}){return r.displayName==='anonymous'||!r.name?'':r.name;}
