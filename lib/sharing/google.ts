import 'server-only';
/** Only the existing Google provider's verified claims can reach the exchange. */
export async function invitedGoogleEmail(email:string){
 if(process.env.EXTERNAL_COLLABORATION_ENABLED!=='true')return false;
 try{const {marketingDatabase}=await import('@/lib/marketing/database');const {mayIssueSharing}=await import('./adapters');const sql=marketingDatabase();const [control]=await sql.unsafe("SELECT enabled FROM collaboration_runtime.control WHERE id='live'");if(!control?.enabled)return false;const grants=await sql.unsafe("SELECT issuer FROM collaboration_runtime.grants WHERE published=true AND audience='recipients' AND recipients @> $1::text::jsonb AND expires_at>now() AND revoked_at IS NULL LIMIT 100",[JSON.stringify([email])]);for(const grant of grants)if(await mayIssueSharing(grant.issuer))return true;return false;}catch{return false;}
}
