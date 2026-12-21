import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole,getPermissions,directProjects,ownedProjects} from '@/lib/access';
import {cleanProfile} from '@/lib/people/model';
import {PeopleError,profileOf,saveProfile,setPhoto} from '@/lib/people/store';

const headers={'Cache-Control':'no-store'};
const failure=(error:unknown)=>NextResponse.json({error:error instanceof PeopleError?error.message:'Profile unavailable.'},{status:error instanceof PeopleError?error.status:502,headers});
async function caller(){
 const user=await getChatGPTUser();if(!user)throw new PeopleError('Sign in required.',401);
 const role=await getRole(user.email);if(!role)throw new PeopleError('Access not assigned.',403);
 const permissions=await getPermissions(user.email);
 // Someone who only edits a project from outside gets the short profile: no employment facts are returned to them.
 const external=!Object.values(permissions||{}).some(level=>level==='read'||level==='edit');
 return {user,role,external};
}
export async function GET(){try{
 const {user,role,external}=await caller(),profile=await profileOf(user.email,user.email);
 if(!profile)throw new PeopleError('Profile unavailable.',503);
 const projects=external?[]:[...new Set([...await directProjects(user.email),...await ownedProjects(user.email)])];
 if(external){profile.employeeId='';profile.employmentType='';profile.manager='';}
 return NextResponse.json({profile,name:user.fullName||user.displayName||'',role,external,projects},{headers});
}catch(error){return failure(error);}}

export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new PeopleError('Open this action from Planner.',403);
 const {user}=await caller(),body=await request.json().catch(()=>null) as {fields?:unknown;photo?:unknown}|null;
 let profile=await profileOf(user.email,user.email);
 if(body?.fields!==undefined){
  let patch;try{patch=cleanProfile(body.fields,'self');}catch(error){throw new PeopleError(error instanceof Error?error.message:'Check the profile.',/administrator/.test(String(error))?403:400);}
  profile=await saveProfile(user.email,patch,user.email,'profile');
 }
 if(body?.photo!==undefined){
  if(body.photo===null)profile=await setPhoto(user.email,null,user.email);
  else{
   const match=typeof body.photo==='string'?/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(body.photo):null;
   if(!match||match[2].length>160000)throw new PeopleError('Use a JPEG, PNG or WebP photo. It is resized before upload; this one is still too large.');
   profile=await setPhoto(user.email,{mime:match[1],data:match[2]},user.email);
  }
 }
 return NextResponse.json({ok:true,profile},{headers});
}catch(error){return failure(error);}}
