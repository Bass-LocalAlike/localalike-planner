import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {callUGC,noStore} from '@/lib/ugc/server';
import {evidenceObject} from '@/lib/ugc/evidence';
export async function GET(_request:Request,{params}:{params:Promise<{key:string}>}){try{const user=await getChatGPTUser();if(!user||!(await pageAccess(user.email,'marketing.ugc')).view)return NextResponse.json({error:'UGC access required.'},{status:403,headers:noStore});const object=await evidenceObject((await params).key);await callUGC({action:'getCollaboration',collaborationId:object.customMetadata?.collaborationId},user.email);return new Response(object.body,{headers:{...noStore,'Content-Type':object.httpMetadata?.contentType||'application/octet-stream','Content-Disposition':'attachment; filename="ugc-evidence"'}});}catch{return NextResponse.json({error:'Evidence is unavailable for your account.'},{status:404,headers:noStore});}}
