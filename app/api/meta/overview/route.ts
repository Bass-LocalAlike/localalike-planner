import {shown} from "@/lib/shown-error";
import { readAdSpend } from "@/lib/meta/ad-spend";
import { connectedPages,analyticsPage,analyticsReader,requireAnalytics,graph as sharedGraph } from "@/lib/meta/connections";
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole,pageAccess } from "@/lib/access";
import { decryptValue } from "@/lib/secure-value";

const GRAPH="https://graph.facebook.com/v26.0",BUSINESS_ID="977019441021429";
type Asset={id?:string;name?:string;access_token?:string;instagram_business_account?:{id?:string;username?:string}};
type Insight={name?:string;values?:Array<{value?:number|string|Record<string,number>}>};
type MetaPost={id:string;platform:"facebook"|"instagram";account:string;createdAt:string;message:string;permalink:string;thumbnail:string;views:number;reach:number;interactions:number;clicks:number;spend:number};

async function collect(graph:ReturnType<typeof analyticsReader>,path:string,token:string,params:Record<string,string>,pages=3){const rows:unknown[]=[];let result=await graph(path,token,params),round=0;while(true){rows.push(...(result.data||[]));if(!result.paging?.next||++round>=pages)break;result=await analyticsPage(result.paging.next,token,graph)}return rows}
function metric(data:Insight[]|undefined,names:string[]){for(const name of names){const found=data?.find(item=>item.name===name)?.values?.[0]?.value;if(typeof found==="number")return found;if(typeof found==="string"&&Number.isFinite(Number(found)))return Number(found);if(found&&typeof found==="object")return Object.values(found).reduce((sum,item)=>sum+Number(item||0),0)}return 0}

export async function GET(request:Request){
 const user=await getChatGPTUser(),role=user?await getRole(user.email):null;if(!user||!role)return NextResponse.json({error:"Sign in required"},{status:401});
 const allowed=await Promise.all((["marketing.performance","marketing.overview"] as const).map(key=>pageAccess(user.email,key)));if(!allowed.some(page=>page.view))return NextResponse.json({error:"Marketing Performance access is required."},{status:403,headers:{"Cache-Control":"no-store"}});
 const stored=await env.DB!.prepare("SELECT encrypted_token AS encryptedToken, assets_json AS assetsJson FROM meta_connections ORDER BY CASE WHEN token_type LIKE 'page:%' THEN 1 ELSE 0 END, id DESC LIMIT 1").first<{encryptedToken:string;assetsJson:string}>();if(!stored)return NextResponse.json({error:"Connect Meta first"},{status:409});
 try{
  const url=new URL(request.url),days=Math.max(1,Math.min(90,Number(url.searchParams.get("days")||7)||7)),platform=url.searchParams.get("platform")||"all",until=new Date(),since=new Date(until.getTime()-(days-1)*86400000),sinceDate=since.toISOString().slice(0,10),untilDate=new Date(until.getTime()+86400000).toISOString().slice(0,10);
  const token=await decryptValue(stored.encryptedToken),connected=await connectedPages();if(!connected.length)throw new Error("No Facebook Pages are assigned to this Meta connection");
  const cache=(globalThis.caches as (CacheStorage & {default?:Cache})|undefined)?.default;
  const identity=JSON.stringify([days,platform,sinceDate,untilDate,connected.map(p=>[p.id,p.updatedAt,p.instagram_business_account?.id])]);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity));
  const key='https://planner.localalike.com/__internal/overview/'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  const hit=await cache?.match(key).catch(()=>undefined);
  if(hit)return NextResponse.json(await hit.json(),{headers:{'Cache-Control':'private, no-store'}});
  await requireAnalytics();
  const graph=analyticsReader();
  const posts:MetaPost[]=[],warnings:string[]=[];
  async function insights(id:string,token:string,metrics:string[]):Promise<Insight[]>{
   try{return (await graph(id+'/insights',token,{metric:metrics.join(',')})).data||[];}
   catch(e){
    if(!(e instanceof Error&&e.message.includes('(100)'))){warnings.push('Some metrics are unavailable');return [];}
    const rows:Insight[]=[];
    for(const metric of metrics)try{rows.push(...((await graph(id+'/insights',token,{metric})).data||[]));}catch{warnings.push('Some metrics are unavailable');}
    return rows;
   }
  }
  await Promise.all(connected.map(async asset=>{const pageToken=asset.access_token||token,jobs:Promise<void>[]=[];
   if(platform!=="instagram"&&asset.id)jobs.push((async()=>{try{const feed=await collect(graph,`${asset.id}/published_posts`,pageToken,{fields:"id,message,created_time,permalink_url,full_picture,shares,comments.limit(0).summary(true),reactions.limit(0).summary(true)",since:sinceDate,until:untilDate,limit:"100"},2) as Array<{id:string;message?:string;created_time?:string;permalink_url?:string;full_picture?:string;shares?:{count?:number};comments?:{summary?:{total_count?:number}};reactions?:{summary?:{total_count?:number}}}>;const rows=await Promise.all(feed.map(async post=>{const data=await insights(post.id,pageToken,["post_impressions","post_impressions_unique","post_media_view","post_engaged_users","post_clicks"]),fallback=Number(post.shares?.count||0)+Number(post.comments?.summary?.total_count||0)+Number(post.reactions?.summary?.total_count||0);return {id:post.id,platform:"facebook" as const,account:asset.name||"Facebook",createdAt:post.created_time||"",message:post.message||"Untitled Facebook post",permalink:post.permalink_url||"",thumbnail:post.full_picture||"",views:metric(data,["post_media_view","post_impressions","post_impressions_unique"]),reach:metric(data,["post_impressions_unique"]),interactions:metric(data,["post_engaged_users"])||fallback,clicks:metric(data,["post_clicks"]),spend:0}}));posts.push(...rows)}catch(error){warnings.push(error instanceof Error?shown(error):"Facebook data unavailable")}})());
   const ig=asset.instagram_business_account;if(platform!=="facebook"&&ig?.id)jobs.push((async()=>{try{const media=await collect(graph,`${ig.id}/media`,pageToken,{fields:"id,caption,timestamp,permalink,media_url,thumbnail_url,like_count,comments_count",limit:"100"},3) as Array<{id:string;caption?:string;timestamp?:string;permalink?:string;media_url?:string;thumbnail_url?:string;like_count?:number;comments_count?:number}>;const recent=media.filter(post=>post.timestamp&&new Date(post.timestamp)>=since&&new Date(post.timestamp)<=until);const rows=await Promise.all(recent.map(async post=>{const data=await insights(post.id,pageToken,["views","reach","total_interactions"]);return {id:post.id,platform:"instagram" as const,account:ig.username?`@${ig.username}`:"Instagram",createdAt:post.timestamp||"",message:post.caption||"Untitled Instagram post",permalink:post.permalink||"",thumbnail:post.thumbnail_url||post.media_url||"",views:metric(data,["views","reach"]),reach:metric(data,["reach"]),interactions:metric(data,["total_interactions"])||Number(post.like_count||0)+Number(post.comments_count||0),clicks:0,spend:0}}));posts.push(...rows)}catch(error){warnings.push(error instanceof Error?shown(error):"Instagram data unavailable")}})());await Promise.all(jobs)}));
  const adSpend=await readAdSpend((path,params)=>graph(path,token,params),sinceDate,until.toISOString().slice(0,10));warnings.push(...adSpend.warnings);
  const spend=adSpend.amount;
  posts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));const totals=posts.reduce((sum,post)=>({posts:sum.posts+1,views:sum.views+post.views,reach:sum.reach+post.reach,interactions:sum.interactions+post.interactions,clicks:sum.clicks+post.clicks,spend:sum.spend}),{posts:0,views:0,reach:0,interactions:0,clicks:0,spend});totals.spend=spend;
  const dates=Array.from({length:days},(_,index)=>new Date(since.getTime()+index*86400000).toISOString().slice(0,10)),trend=dates.map(date=>{const rows=posts.filter(post=>post.createdAt.startsWith(date));return {date,reach:rows.reduce((sum,row)=>sum+row.reach,0),interactions:rows.reduce((sum,row)=>sum+row.interactions,0)}});
  const summary={source:"meta",period:{days,since:sinceDate,until:until.toISOString().slice(0,10),label:`Last ${days} days`},totals,adSpend,platforms:{facebook:{posts:posts.filter(post=>post.platform==="facebook").length,reach:posts.filter(post=>post.platform==="facebook").reduce((sum,post)=>sum+post.reach,0)},instagram:{posts:posts.filter(post=>post.platform==="instagram").length,reach:posts.filter(post=>post.platform==="instagram").reduce((sum,post)=>sum+post.reach,0)}},trend,posts,warnings:[...new Set(warnings)].slice(0,4),refreshedAt:new Date().toISOString()};
  if(posts.length)await cache?.put(key,Response.json(summary,{headers:{'Cache-Control':'public,max-age='+(warnings.length?300:3600)}})).catch(()=>{});
  return NextResponse.json(summary,{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return NextResponse.json({error:error instanceof Error?shown(error):"Unable to load Meta insights"},{status:502,headers:{"Cache-Control":"no-store"}})}
}
