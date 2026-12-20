import {googleAuthConfigured,portableAuthEnabled} from '@/lib/auth/google';
import {safeAuthReturn} from '@/lib/auth/google-policy';
import {staffOrigin} from '@/lib/website/hosts';
// GET displays Auth.js's confirmation; its CSRF-protected POST clears the session.
export async function GET(request:Request){
 if(!portableAuthEnabled())return new Response('Not found',{status:404});
 if(!googleAuthConfigured())return new Response('Sign-in is not configured.',{status:503});
 const target=new URL('/api/auth/signout',staffOrigin(request));
 target.searchParams.set('callbackUrl',safeAuthReturn(new URL(request.url).searchParams.get('return_to')));
 return Response.redirect(target,303);
}
