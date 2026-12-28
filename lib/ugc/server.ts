export type UGCRow=Record<string,string|number>;
export type UGCPage={records:UGCRow[];total:number;nextOffset:number|null};
export type UGCRights={staff:boolean;marketing:boolean;approve:boolean;finance:boolean;financeEdit?:boolean;admin?:boolean;email:string};
export type UGCCapabilities={version:string;permissions:UGCRights;writeActions:string[]};
export const PRIVATE_FIELDS=['Direct Cost (THB)','Gross Profit (THB)','Gross Margin (%)','financials','Reporting Token Reference','Request Fingerprint','Result JSON','Request Error'];
export const READS=['getCapabilities','getOverview','getCreators','getCreator','getCollaborations','getCollaboration','getDeliverables','getAssessments','getHistory','getGuidelines','getSettings','calculateEligibility'];
export const WRITES=['setCollaborationProject','createCreator','updateCreator','saveAssessment','createCollaboration','updateCollaboration','rejectCollaboration','resubmitCollaboration','reviewSponsorship','approveCollaboration','confirmCollaboration','updateDeliverable','verifyDeliverable','revokeReportingLink','renewReportingLink'];
export const APPROVALS=['approveCollaboration','rejectCollaboration','reviewSponsorship'];
export const MARKETING=['setCollaborationProject','updateCreator','updateDeliverable','verifyDeliverable'];
export const noStore={'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
function requireDatabase(){if(process.env.MARKETING_STORAGE_PROVIDER!=='supabase')throw Error('The Local Alike database connection is not configured.');}
export async function callPublic<T=unknown>(body:Record<string,unknown>):Promise<T>{requireDatabase();if(!['getCreatorReport','submitCreatorReport'].includes(String(body.action)))throw Error('Unsupported public reporting action.');const {callMarketingDatabase}=await import('@/lib/marketing/database');return await callMarketingDatabase({...body,action:'ugc.'+body.action}) as T;}
export async function callUGC<T=unknown>(body:Record<string,unknown>,email:string):Promise<T>{requireDatabase();const {callMarketingDatabase}=await import('@/lib/marketing/database');return await callMarketingDatabase({...body,userEmail:email,action:'ugc.'+body.action}) as T;}
export function redactUGC(value:unknown,finance:boolean):unknown{if(Array.isArray(value))return value.filter(v=>finance||!v||typeof v!=='object'||!PRIVATE_FIELDS.includes(String((v as Record<string,unknown>)['Field Changed']))).map(v=>redactUGC(v,finance));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k])=>!['Reporting Token Reference','Request Fingerprint','Result JSON','Request Error'].includes(k)&&(finance||!PRIVATE_FIELDS.includes(k))).map(([k,v])=>[k,redactUGC(v,finance)]));return value;}
export function validToken(token:unknown):token is string{return typeof token==='string'&&/^[a-f0-9]{64}$/i.test(token);}
