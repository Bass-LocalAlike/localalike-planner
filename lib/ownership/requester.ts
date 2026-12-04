import {getRole} from '@/lib/access';
/** Caller identity comes from the session; alternative requester is an explicit audited declaration. */
export async function requesterIdentity(raw:unknown,actor:string){if(raw===undefined)return undefined;if(raw==='')throw Error('Choose the original requester.');const email=raw==='self'?actor:String(raw).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!await getRole(email))throw Error('Select an existing company account as the original requester.');return email;}
