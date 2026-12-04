import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {OWNER_EMAIL} from '@/lib/access';
import {noStore} from '@/lib/ugc/server';
async function owner(){const user=await getChatGPTUser();return user?.email.toLowerCase()===OWNER_EMAIL;}
export async function GET(){if(!await owner())return NextResponse.json({error:'Owner access required.'},{status:403,headers:noStore});return NextResponse.json({configured:process.env.MARKETING_STORAGE_PROVIDER==='supabase',canConfigure:false,provider:'supabase'},{headers:noStore});}
export async function POST(){if(!await owner())return NextResponse.json({error:'Owner access required.'},{status:403,headers:noStore});return NextResponse.json({error:'This connection has been retired. Creator partnerships use the Local Alike database.'},{status:410,headers:noStore});}
