import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {WORK_VIEWS} from '@/lib/work/config';
import {readWork} from '@/lib/work/read';
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 try{const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});
 const params=new URL(request.url).searchParams,mode=params.get('work')||'all';if(!['all','tasks'].includes(mode))return NextResponse.json({error:'Choose a valid work filter.'},{status:400,headers});
 const attention=params.get('attention');if(attention&&!['all','tasks','followups','review'].includes(attention))return NextResponse.json({error:'Choose a valid attention view.'},{status:400,headers});
 const scope=params.get('scope')||'personal',view=Object.prototype.hasOwnProperty.call(WORK_VIEWS,scope)?WORK_VIEWS[scope]:undefined;if(!view)return NextResponse.json({error:'Unknown work view.'},{status:400,headers});
 if(!(await pageAccess(user.email,view.permission)).view)return NextResponse.json({error:'This work view is not available for your account.'},{status:403,headers});
 return NextResponse.json(await readWork(scope,user.email,{tasksOnly:mode==='tasks',...(attention?{attention:attention as 'all'|'tasks'|'followups'|'review'}:{})}),{headers});
 }catch{return NextResponse.json({error:'Work could not be loaded. Please retry.'},{status:502,headers});}
}
