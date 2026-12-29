import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directProjects,getPermissions,getProjectScope,getRole,ownedProjects,OWNER_EMAIL} from '@/lib/access';
import {editorSections} from '@/lib/project-access-policy';
import {peopleCaps} from '@/lib/people/directory';
import {emailOf} from '@/lib/people/model';
import {allProfiles,audit,history,PeopleError} from '@/lib/people/store';

const headers={'Cache-Control':'no-store'};
/**
 * Read-only answers about one person: their change history, or what their access evaluates to.
 * The preview calls the same functions a real request from that person would, and signs nobody in.
 */
export async function GET(request:Request){try{
 const user=await getChatGPTUser();if(!user)throw new PeopleError('Sign in required.',401);
 const caps=await peopleCaps(user.email),url=new URL(request.url),view=url.searchParams.get('view'),email=emailOf(url.searchParams.get('email'));
 if(view==='identities'){
  // Name and photo only, for showing the same person the same way everywhere.
  // Accounts limited to selected projects never get the staff list (the rule in /api/work/assign-options): they get themselves.
  const internal=await getProjectScope(caps.email)===null&&Object.values(caps.permissions).some(level=>level!=='none'),profiles=[...(await allProfiles()).values()];
  return NextResponse.json({people:profiles.filter(profile=>internal||profile.email===caps.email).map(profile=>({id:profile.id,email:profile.email,name:profile.displayName,nickname:profile.nickname,photo:profile.photo}))},{headers});
 }
 if(view==='history'){
  if(!caps.access&&!caps.org&&email!==caps.email)throw new PeopleError('History is not available for your account.',403);
  const entries=await history(email||'organization');
  // Someone who manages the organization but not access does not read access changes, and the reverse.
  return NextResponse.json({entries:entries.filter(entry=>email===caps.email||(entry.kind==='access'||entry.kind==='preview'?caps.access:entry.kind==='organization'?caps.org||caps.access:true))},{headers});
 }
 if(view==='preview'){
  if(!caps.access)throw new PeopleError('Only people who manage access can preview it.',403);
  if(!/^\S+@\S+\.\S+$/.test(email))throw new PeopleError('Choose a person.');
  const [role,permissions,direct,owned,scope]=await Promise.all([getRole(email),getPermissions(email),directProjects(email),ownedProjects(email),getProjectScope(email)]);
  await audit(caps.email,email,'preview','Access previewed (read-only)');
  return NextResponse.json({email,role,granted:!!role&&!!permissions,permissions,owner:email===OWNER_EMAIL,
   scope:role?scope:[],ownedProjects:owned,directProjects:direct,
   projects:[...new Set([...(scope||[]),...direct])].map(id=>{const sections=editorSections(direct,id);return {id,owner:owned.includes(id),restricted:sections.edit,kpis:!sections.edit,budget:!sections.edit};})},{headers});
 }
 throw new PeopleError('Unknown view.');
}catch(error){return NextResponse.json({error:error instanceof PeopleError?error.message:'Unavailable.'},{status:error instanceof PeopleError?error.status:502,headers});}}
