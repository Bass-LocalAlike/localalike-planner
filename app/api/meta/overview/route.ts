import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { decryptValue } from "@/lib/secure-value";

const GRAPH = "https://graph.facebook.com/v26.0";
const BUSINESS_ID = "977019441021429";
type Asset = {id?:string;name?:string;access_token?:string;instagram_business_account?:{id?:string;username?:string}};
type InsightValue = { name?: string; values?: Array<{ value?: number }> };

function bounds(month: string | null) {
  const now = new Date(), year = now.getFullYear();
  const index = month ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].indexOf(month) : -1;
  const start = index >= 0 ? new Date(Date.UTC(year, index, 1)) : new Date(Date.now() - 30 * 86400000);
  const end = index >= 0 ? new Date(Date.UTC(year, index + 1, 1)) : new Date();
  return { since: start.toISOString().slice(0,10), until: end.toISOString().slice(0,10), label: index >= 0 ? start.toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"}) : "Last 30 days" };
}
async function graph(path: string, token: string, params: Record<string,string> = {}) {
  const url = new URL(`${GRAPH}/${path}`);
  Object.entries(params).forEach(([key,value])=>url.searchParams.set(key,value));
  url.searchParams.set("access_token", token);
  const response = await fetch(url,{cache:"no-store"});
  const body = await response.json() as Record<string,unknown> & { error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || "Meta insights request failed");
  return body;
}
function metric(data: InsightValue[] | undefined, name: string) { return Number(data?.find(item=>item.name===name)?.values?.[0]?.value || 0); }
async function discoverAssets(token:string,storedJson:string){
  const fields="id,name,access_token,instagram_business_account{id,username,name}",found=new Map<string,Asset>();
  const collect=(items?:Asset[])=>{for(const item of items||[])if(item.id)found.set(item.id,item)};
  try{collect((await graph("me/accounts",token,{fields,limit:"100"}) as {data?:Asset[]}).data)}catch{}
  for(const edge of ["owned_pages","client_pages"]){try{collect((await graph(`${BUSINESS_ID}/${edge}`,token,{fields,limit:"100"}) as {data?:Asset[]}).data)}catch{}}
  if(!found.size){try{collect(JSON.parse(storedJson||"[]") as Asset[])}catch{}}
  return [...found.values()];
}

export async function GET(request: Request) {
  const user = await getChatGPTUser(), role = user ? await getRole(user.email) : null;
  if (!user || !role) return NextResponse.json({error:"Sign in required"},{status:401});
  const stored = await env.DB.prepare("SELECT encrypted_token AS encryptedToken, assets_json AS assetsJson FROM meta_connections ORDER BY id DESC LIMIT 1").first<{encryptedToken:string;assetsJson:string}>();
  if (!stored) return NextResponse.json({error:"Connect Meta first"},{status:409});
  try {
    const token = await decryptValue(stored.encryptedToken), period = bounds(new URL(request.url).searchParams.get("month"));
    const assets = await discoverAssets(token,stored.assetsJson);
    if (!assets.length) throw new Error("No Facebook Pages are assigned to this Meta system user");
    let facebookPosts = 0, instagramPosts = 0, facebookReach = 0, instagramReach = 0, interactions = 0, clicks = 0, spend = 0;
    const insightErrors:string[] = [];
    for (const asset of assets) {
      const assetToken = asset.access_token || token;
      if (asset.id) {
        const posts = await graph(`${asset.id}/posts`,assetToken,{fields:"id",since:period.since,until:period.until,limit:"100"}) as {data?:Array<{id:string}>};
        facebookPosts += posts.data?.length || 0;
        const results = await Promise.all((posts.data || []).slice(0,100).map(async post=>{
          try { return await graph(`${post.id}/insights`,assetToken,{metric:"post_impressions_unique,post_engaged_users,post_clicks"}) as {data?:InsightValue[]}; } catch (error) { insightErrors.push(error instanceof Error?error.message:"Facebook insights unavailable"); return {data:[]}; }
        }));
        for (const result of results) { facebookReach += metric(result.data,"post_impressions_unique"); interactions += metric(result.data,"post_engaged_users"); clicks += metric(result.data,"post_clicks"); }
      }
      const ig = asset.instagram_business_account;
      if (ig?.id) {
        const media = await graph(`${ig.id}/media`,assetToken,{fields:"id",since:period.since,until:period.until,limit:"100"}) as {data?:Array<{id:string}>};
        instagramPosts += media.data?.length || 0;
        const results = await Promise.all((media.data || []).slice(0,100).map(async post=>{
          try { return await graph(`${post.id}/insights`,assetToken,{metric:"views,reach,total_interactions"}) as {data?:InsightValue[]}; }
          catch { try { return await graph(`${post.id}/insights`,assetToken,{metric:"reach,total_interactions"}) as {data?:InsightValue[]}; } catch (error) { insightErrors.push(error instanceof Error?error.message:"Instagram insights unavailable"); return {data:[]}; } }
        }));
        for (const result of results) { instagramReach += metric(result.data,"views") || metric(result.data,"reach"); interactions += metric(result.data,"total_interactions"); }
      }
    }
    try {
      const accounts = await graph("me/adaccounts",token,{fields:"id",limit:"100"}) as {data?:Array<{id:string}>};
      const results = await Promise.all((accounts.data || []).map(account=>graph(`${account.id}/insights`,token,{fields:"spend",time_range:JSON.stringify({since:period.since,until:period.until})}).catch(()=>({data:[]})) as Promise<{data?:Array<{spend?:string}>}>));
      spend = results.reduce((sum,result)=>sum+Number(result.data?.[0]?.spend||0),0);
    } catch {}
    if (insightErrors.length && facebookReach + instagramReach + interactions + clicks === 0) throw new Error(insightErrors[0]);
    return NextResponse.json({source:"meta",period,totals:{posts:facebookPosts+instagramPosts,views:facebookReach+instagramReach,interactions,clicks,spend},platforms:{facebook:{posts:facebookPosts,views:facebookReach},instagram:{posts:instagramPosts,views:instagramReach}},warnings:Array.from(new Set(insightErrors)).slice(0,3)},{headers:{"Cache-Control":"no-store"}});
  } catch (error) { return NextResponse.json({error:error instanceof Error?error.message:"Unable to load Meta insights"},{status:502}); }
}
