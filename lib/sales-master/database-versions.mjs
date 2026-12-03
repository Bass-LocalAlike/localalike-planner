import {createHash} from 'node:crypto';
export const canonicalRow=row=>row.map(value=>String(value??''));
// The existing Apps Script digest uses its default ASCII charset. Retain it only
// for imported, unchanged rows and old request/event hashes; never for new versions.
export const legacyDigest=text=>createHash('sha256').update(String(text).replace(/[^\x00-\x7f]/gu,'?')).digest('base64url');
export function rowVersion(name,row,index,initial){
 const values=canonicalRow(row),old=initial[name]?.rows[index],revision=Number(initial[name]?.rowRevisions?.[index]||0)+(old&&JSON.stringify(values)===JSON.stringify(canonicalRow(old))?0:1);
 return revision? 'v2-'+createHash('sha256').update(JSON.stringify([revision,values])).digest('base64url').slice(0,32):legacyDigest(JSON.stringify(values)).slice(0,32);
}
