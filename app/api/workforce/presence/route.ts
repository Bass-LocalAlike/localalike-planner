import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {officePresence} from '@/lib/workforce/presence-store';
const headers={'Cache-Control':'no-store'};
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});
 if(!(await pageAccess(user.email,'marketing.tasks')).view)return NextResponse.json({error:'Office access required.'},{status:403,headers});
 if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Open the office from Planner.'},{status:403,headers});
 if(!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'JSON required.'},{status:415,headers});
 try{const text=await request.text();if(text.length>600)return NextResponse.json({error:'Presence request too large.'},{status:413,headers});const body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid presence.');return NextResponse.json(await officePresence(user,body),{headers});}catch{return NextResponse.json({error:'Office presence could not be updated. Reconnect shortly.'},{status:503,headers});}
}
