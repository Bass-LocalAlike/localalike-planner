import {googleAuthConfigured,portableAuthEnabled} from '@/lib/auth/google';
import {safeAuthReturn} from '@/lib/auth/google-policy';
import {staffOrigin} from '@/lib/website/hosts';
export async function GET(request:Request){
 if(!portableAuthEnabled())return new Response('Not found',{status:404});
 if(!googleAuthConfigured())return new Response('Google sign-in is being prepared. Please try again after setup is complete.',{status:503,headers:{'Cache-Control':'no-store'}});
 const target=new URL('/sign-in',staffOrigin(request));
 target.searchParams.set('callbackUrl',safeAuthReturn(new URL(request.url).searchParams.get('return_to')));
 return Response.redirect(target,303);
}
