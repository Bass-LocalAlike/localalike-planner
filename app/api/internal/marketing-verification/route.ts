import {getChatGPTUser} from '@/app/chatgpt-auth';
import {OWNER_EMAIL} from '@/lib/access';
import {verifyMarketingDatabase} from '@/lib/marketing/verify';
export async function GET(request:Request){
 const headers={'Cache-Control':'private, no-store'};
 const user=await getChatGPTUser();if(!user)return Response.json({error:'Sign in required'},{status:401,headers});if(user.email.toLowerCase()!==OWNER_EMAIL)return Response.json({error:'Forbidden'},{status:403,headers});
 if(process.env.MARKETING_STORAGE_PROVIDER!=='supabase'||new URL(request.url).search)return Response.json({error:'Unavailable'},{status:404,headers});
 try{return Response.json(await verifyMarketingDatabase(user.email),{headers});}catch(error){console.error('Marketing verification failed:',error instanceof Error?error.message:'Unknown error');return Response.json({error:'Verification did not pass. Existing records are retained.'},{status:503,headers});}
}
