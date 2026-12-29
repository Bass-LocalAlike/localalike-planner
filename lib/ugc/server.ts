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
/** The creator's private reporting address. Whoever holds it can report as the creator, so only people who can edit Creator partnerships get it. */
export const REPORTING_LINK_FIELDS=['Creator Reporting Link','reportingLink'];
/** Sent in place of the link to view-only staff: 'Yes' when a link exists, so the page can still show its status and expiry. */
export const REPORTING_LINK_FLAG='Reporting Link Active';
/**
 * Removes what this person may not read from any UGC result.
 * finance: may see costs and margins. reportingLink: may see the creator's private reporting address (UGC edit); otherwise it is blanked
 * and replaced by a yes/no flag, and its change history is left out.
 */
export function redactUGC(value:unknown,finance:boolean,reportingLink=false):unknown{if(Array.isArray(value))return value.filter(v=>{if(!v||typeof v!=='object')return true;const changed=String((v as Record<string,unknown>)['Field Changed']);return (finance||!PRIVATE_FIELDS.includes(changed))&&(reportingLink||!REPORTING_LINK_FIELDS.includes(changed));}).map(v=>redactUGC(v,finance,reportingLink));if(value&&typeof value==='object'){const out=Object.fromEntries(Object.entries(value).filter(([k])=>!['Reporting Token Reference','Request Fingerprint','Result JSON','Request Error'].includes(k)&&(finance||!PRIVATE_FIELDS.includes(k))).map(([k,v])=>[k,redactUGC(v,finance,reportingLink)])) as Record<string,unknown>;if(!reportingLink)for(const key of REPORTING_LINK_FIELDS)if(key in out){if(key==='Creator Reporting Link')out[REPORTING_LINK_FLAG]=String(out[key]??'').trim()?'Yes':'No';out[key]='';}return out;}return value;}
export function validToken(token:unknown):token is string{return typeof token==='string'&&/^[a-f0-9]{64}$/i.test(token);}
