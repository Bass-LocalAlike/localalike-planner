import type {Department} from './model';
/**
 * Request types offered in the New Request popup. Each type suggests a receiving department,
 * shows only its own extra fields and starts the details with a short template.
 * Confidential types (HR and money) are hidden from department members who are not receiving heads,
 * the named responsible person or the task owner. Change this list through code review.
 */
export type RequestField={key:string;label:string;placeholder?:string;options?:readonly string[]};
export type RequestType={id:string;label:string;department:Department|null;group:string;template:string;fields:readonly RequestField[];confidential?:boolean};
const channel={key:'channel',label:'Channel',options:['Facebook','Instagram','TikTok','LINE OA','Website','Print','Event','Other']} as const;
export const REQUEST_TYPES:readonly RequestType[]=[
 {id:'artwork',label:'Artwork',department:'marketing',group:'Marketing',template:'What it is for:\nSize / format:\nKey message:\nReference material:',fields:[channel,{key:'format',label:'Size or format',placeholder:'e.g. 1080×1350, A4 poster'}]},
 {id:'content',label:'Content',department:'marketing',group:'Marketing',template:'Topic:\nAudience:\nKey points:\nLinks or references:',fields:[channel,{key:'language',label:'Language',options:['Thai','English','Thai and English']}]},
 {id:'campaign',label:'Campaign',department:'marketing',group:'Marketing',template:'Goal:\nAudience:\nTimeline:\nBudget (if known):',fields:[{key:'budget',label:'Budget (if known)',placeholder:'THB'}]},
 {id:'photography',label:'Photography or video',department:'marketing',group:'Marketing',template:'What to capture:\nLocation:\nShot list:\nWhere it will be used:',fields:[{key:'location',label:'Location'},{key:'shootDate',label:'Preferred shoot date',placeholder:'e.g. 12 Jan, morning'}]},
 {id:'social',label:'Social media post',department:'marketing',group:'Marketing',template:'Post idea:\nCaption notes:\nLink to include:',fields:[channel]},
 {id:'quotation',label:'Quotation',department:'sales',group:'Sales',template:'Customer:\nTrip or service:\nGroup size:\nTravel dates:',fields:[{key:'customer',label:'Customer'},{key:'groupSize',label:'Group size',placeholder:'e.g. 24 people'}]},
 {id:'proposal',label:'Proposal',department:'sales',group:'Sales',template:'Customer:\nObjective:\nWhat to include:',fields:[{key:'customer',label:'Customer'}]},
 {id:'customer-support',label:'Customer support',department:'sales',group:'Sales',template:'Customer:\nBooking reference:\nWhat they need:',fields:[{key:'customer',label:'Customer'},{key:'booking',label:'Booking reference'}]},
 {id:'trip',label:'Trip arrangements',department:'operations',group:'Operations',template:'Trip:\nDates:\nGroup size:\nWhat to arrange:',fields:[{key:'tripDates',label:'Trip dates'},{key:'groupSize',label:'Group size'}]},
 {id:'transport',label:'Transportation',department:'operations',group:'Operations',template:'Pick-up:\nDrop-off:\nDate and time:\nPassengers:',fields:[{key:'pickup',label:'Pick-up'},{key:'passengers',label:'Passengers'}]},
 {id:'accommodation',label:'Accommodation',department:'operations',group:'Operations',template:'Location:\nCheck-in / check-out:\nRooms:',fields:[{key:'stay',label:'Check-in / check-out'},{key:'rooms',label:'Rooms'}]},
 {id:'project-support',label:'Project support',department:'projects',group:'Projects',template:'Project:\nWhat help is needed:\nTimeline:',fields:[]},
 {id:'coordination',label:'Coordination',department:'projects',group:'Projects',template:'Who is involved:\nWhat needs coordinating:\nKey dates:',fields:[]},
 {id:'documentation',label:'Documentation',department:'projects',group:'Projects',template:'Document needed:\nPurpose:\nDue for:',fields:[]},
 {id:'payment',label:'Payment',department:'finance',group:'Finance',template:'Pay to:\nAmount:\nReason:\nSupporting documents attached:',fields:[{key:'amount',label:'Amount',placeholder:'THB'},{key:'payee',label:'Pay to'}],confidential:true},
 {id:'reimbursement',label:'Reimbursement',department:'finance',group:'Finance',template:'Expense:\nAmount:\nDate spent:\nReceipts attached:',fields:[{key:'amount',label:'Amount',placeholder:'THB'}],confidential:true},
 {id:'invoice',label:'Invoice',department:'finance',group:'Finance',template:'Customer:\nAmount:\nBooking or project:',fields:[{key:'amount',label:'Amount',placeholder:'THB'}]},
 {id:'budget-review',label:'Budget review',department:'finance',group:'Finance',template:'Project or activity:\nBudget amount:\nWhat to review:',fields:[{key:'amount',label:'Budget amount',placeholder:'THB'}],confidential:true},
 {id:'employee-support',label:'Employee support',department:'central',group:'HR',template:'What you need help with:',fields:[],confidential:true},
 {id:'recruitment',label:'Recruitment',department:'central',group:'HR',template:'Role:\nTeam:\nStart date:\nWhy it is needed:',fields:[{key:'role',label:'Role'}],confidential:true},
 {id:'hr-documents',label:'HR documents',department:'central',group:'HR',template:'Document needed:\nPurpose:',fields:[],confidential:true},
 {id:'approval',label:'Approval',department:'executive',group:'Management',template:'What needs approval:\nOptions considered:\nRecommendation:',fields:[]},
 {id:'decision',label:'Decision',department:'executive',group:'Management',template:'Decision needed:\nBackground:\nDeadline for the decision:',fields:[]},
 {id:'consultation',label:'Consultation',department:'executive',group:'Management',template:'Topic:\nQuestions:',fields:[]},
 {id:'general',label:'General request',department:null,group:'Other',template:'',fields:[]},
];
export const requestType=(id?:string)=>REQUEST_TYPES.find(t=>t.id===id);
/** Server-side check for the stored brief. Unknown keys and oversized values are refused, never kept. */
export function cleanTypeDetails(typeId:unknown,details:unknown,confidential:unknown):{requestType?:string;details?:Record<string,string>;confidential:boolean}{
 if(typeId===undefined||typeId===''){if(details!==undefined&&details!==null&&Object.keys(details as object).length)throw Error('Choose a request type before adding its details.');return {confidential:confidential===true};}
 const type=typeof typeId==='string'?requestType(typeId):undefined;if(!type)throw Error('Choose a valid request type.');
 const out:Record<string,string>={};
 if(details!==undefined){if(!details||typeof details!=='object'||Array.isArray(details))throw Error('Check the request details.');for(const [k,v] of Object.entries(details as Record<string,unknown>)){const field=type.fields.find(f=>f.key===k);if(!field||typeof v!=='string'||v.length>1000)throw Error('Check the request details.');if(v.trim()){if(field.options&&!field.options.includes(v.trim()))throw Error('Choose a listed '+field.label.toLowerCase()+'.');out[k]=v.trim();}}}
 return {requestType:type.id,...(Object.keys(out).length?{details:out}:{}),confidential:!!type.confidential||confidential===true};
}
