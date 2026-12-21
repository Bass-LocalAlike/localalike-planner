import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole} from '@/lib/access';
import {photoOf} from '@/lib/people/store';

/** A profile photo by permanent person id. Signed-in team members only; the version in the URL makes it cacheable. */
export async function GET(request:Request){
 const user=await getChatGPTUser();
 if(!user||!await getRole(user.email))return new Response('Sign in required',{status:401});
 const id=new URL(request.url).searchParams.get('id')||'';
 if(!/^P-[a-f0-9-]{36}$/.test(id))return new Response('Not found',{status:404});
 const photo=await photoOf(id).catch(()=>null);
 if(!photo)return new Response('Not found',{status:404});
 return new Response(Buffer.from(photo.data,'base64'),{headers:{'Content-Type':photo.mime,'Cache-Control':'private, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
}
