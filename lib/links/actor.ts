import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getPermissions} from '@/lib/access';
import {shown} from '@/lib/shown-error';
import {LinkInputError,mayUseLinks} from './model';
import {LinkError} from './store';

export const noStore={'Cache-Control':'private, no-store'};
/** The owner is always the signed-in person. Nothing in a request can name another owner. */
export async function linkActor(){
 const user=await getChatGPTUser();if(!user)throw new LinkError('Sign in required',401);
 if(!mayUseLinks(await getPermissions(user.email)))throw new LinkError('Links & QR is available to staff accounts.',403);
 return user.email.trim().toLowerCase();
}
export function sameOrigin(request:Request){const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)throw new LinkError('Cross-site request refused',403);}
export function linkFailure(error:unknown){
 if(error instanceof LinkError)return NextResponse.json({error:error.message,...error.extra},{status:error.status,headers:noStore});
 if(error instanceof LinkInputError)return NextResponse.json({error:error.message},{status:400,headers:noStore});
 return NextResponse.json({error:error instanceof Error?shown(error):'Could not complete the request'},{status:502,headers:noStore});
}
