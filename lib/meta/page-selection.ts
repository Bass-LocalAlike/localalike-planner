/** Owner-selected Pages for the migration candidate. Source Sites is unchanged.
 * Prefer immutable IDs; exact names cover Pages still awaiting their first grant.
 * Unknown or renamed Pages fail closed until the owner confirms their ID. */
const approvedIds = new Set(['572501476612707', '926565724135069', '1044549515417567', '321685411262954']);
const approvedNames = new Set(['local alike', 'cpot', 'แม่สาน้อย', 'local aroi', 'โลเคิล อร่อย - local aroi']);
export function candidatePageAllowed(page:{id?:unknown;name?:unknown}):boolean {
 if(process.env.PLANNER_RUNTIME!=='vercel'&&process.env.VERCEL!=='1')return true;
 return approvedIds.has(String(page.id||'')) || (typeof page.name==='string'&&approvedNames.has(page.name.normalize('NFC').trim().toLowerCase()));
}

export function selectedInstagram<T extends {instagram_business_account?:{username?:string}}>(page:T):T {
 if(process.env.PLANNER_RUNTIME!=='vercel'&&process.env.VERCEL!=='1')return page;
 const username=page.instagram_business_account?.username?.replace(/^@/,'').toLowerCase();
 if(!username||!['localalike','local_aroi'].includes(username))return {...page,instagram_business_account:undefined};
 return page;
}
