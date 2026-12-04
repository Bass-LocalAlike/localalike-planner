import {getChatGPTUser} from '@/app/chatgpt-auth';
import {OWNER_EMAIL} from '@/lib/access';
import {verifyMarketingDatabase} from '@/lib/marketing/verify';
export async function GET(request:Request){
 const headers={'Cache-Control':'private, no-store'};
 const user=await getChatGPTUser();if(!user)return Response.json({error:'Sign in required'},{status:401,headers});if(user.email.toLowerCase()!==OWNER_EMAIL)return Response.json({error:'Forbidden'},{status:403,headers});
 if(process.env.MARKETING_STORAGE_PROVIDER!=='supabase'||new URL(request.url).search)return Response.json({error:'Unavailable'},{status:404,headers});
 if(request.headers.get('accept')?.includes('text/html'))return new Response(`<!doctype html><html><head><meta name="referrer" content="no-referrer"><title>Database verification</title></head><body><h1>Database verification</h1><p id="status" role="status">Checking the migrated records safely…</p><pre id="result"></pre><script>fetch(location.pathname,{headers:{Accept:'application/json'},cache:'no-store'}).then(async r=>{const b=await r.json();document.getElementById('status').textContent=r.ok&&b.ok?'Checks passed. Original records are unchanged.':b.error||'Check did not pass.';document.getElementById('result').textContent=JSON.stringify(b,null,2);}).catch(()=>{document.getElementById('status').textContent='Connection interrupted. Original records are retained.';});</script></body></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'}});
 try{return Response.json(await verifyMarketingDatabase(user.email),{headers});}catch(error){console.error('Marketing verification failed:',error instanceof Error?error.message:'Unknown error');return Response.json({error:'Verification did not pass. Existing records are retained.'},{status:503,headers});}
}
