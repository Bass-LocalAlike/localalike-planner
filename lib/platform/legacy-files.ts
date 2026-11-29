// The owner chose fresh connections while retaining the original Site as archive.
// Only the fixed, verified original origin is accepted; never forward credentials.
const ARCHIVE='https://content-command-center.bass107894.chatgpt.site';
export function legacyFileRedirect(request:Request){
 if(process.env.PLANNER_RUNTIME!=='vercel'||process.env.PLANNER_LEGACY_ORIGIN!==ARCHIVE)return null;
 const incoming=new URL(request.url);
 if(incoming.pathname!=='/api/sales-master/files'&&!/^\/api\/ugc\/evidence\/[a-f0-9]{64}_[a-f0-9-]{36}$/.test(incoming.pathname))return null;
 const search=incoming.pathname==='/api/sales-master/files'?'?'+new URLSearchParams({key:incoming.searchParams.get('key')||''}):'';
 return new Response(null,{status:307,headers:{Location:new URL(incoming.pathname+search,ARCHIVE).href,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
