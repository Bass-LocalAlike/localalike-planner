import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getPermissions} from '@/lib/access';
import {helpRecords,helpSheets,permittedGuides} from '@/lib/workforce/site-help';
import {callStudio} from '@/lib/studio/server';
import type {Dataset} from '@/lib/studio/model';
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401,headers});const permissions=await getPermissions(user.email);if(!permissions)return NextResponse.json({error:'Workspace access required'},{status:403,headers});const query=(new URL(request.url).searchParams.get('q')||'').trim();if(query.length>100)return NextResponse.json({error:'Use a search of 100 characters or fewer.'},{status:400,headers});const guides=permittedGuides(permissions,query),sheets=helpSheets(permissions);if(query.length<2||!sheets.length)return NextResponse.json({guides,records:[],sourceAvailable:true,searched:false},{headers});try{const data=await callStudio({action:'v4.studio',sheets,currentUserEmail:user.email}) as unknown as Dataset;if(!data.tables||sheets.some(s=>!data.tables[s as keyof Dataset['tables']]))throw Error('Source unavailable');return NextResponse.json({guides,records:helpRecords(data,permissions,query),sourceAvailable:true,searched:true,observedAt:new Date().toISOString()},{headers});}catch{return NextResponse.json({guides,records:[],sourceAvailable:false,searched:true},{headers});}}
