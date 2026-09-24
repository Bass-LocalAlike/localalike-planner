import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { decryptValue } from "@/lib/secure-value";

const GRAPH = "https://graph.facebook.com/v26.0";
const BUSINESS_ID = "977019441021429";
type RequestedPost={row:number;facebookPostLink?:string;instagramPostLink?:string};
type Insight={name?:string;values?:Array<{value?:number}>};
type Metric={views:number;interactions:number;clicks:number;matched:string[]};
type FacebookPost={id:string;permalink_url?:string;shares?:{count?:number};comments?:{summary?:{total_count?:number}};reactions?:{summary?:{total_count?:number}}};
type InstagramPost={id:string;permalink?:string;like_count?:number;comments_count?:number};
type FacebookMatch={id:string;url:string;interactions:number;token:string};

async function graph(path:string,token:string,params:Record<string,string>={}){
 const url=new URL(`${GRAPH}/${path}`);Object.entries(params).forEach(([key,value])=>url.searchParams.set(key,value));url.searchParams.set("access_token",token);
 const response=await fetch(url,{cache:"no-store"}),body=await response.json() as {data?:unknown[];paging?:{next?:string};error?:{message?:string}};
 if(!response.ok)throw new Error(body.error?.message||"Meta request failed");return body;
}
async function graphUrl(url:string){const response=await fetch(url,{cache:"no-store"}),body=await response.json() as {data?:unknown[];paging?:{next?:string};error?:{message?:string}};if(!response.ok)throw new Error(body.error?.message||"Meta request failed");return body}
type Asset={id?:string;name?:string;access_token?:string;instagram_business_account?:{id?:string;username?:string;name?:string}};
async function discoverAssets(token:string,storedJson:string){
 const fields="id,name,access_token,instagram_business_account{id,username,name}";
 const found=new Map<string,Asset>();
 const collect=(items?:Asset[])=>{for(const item of items||[])if(item.id)found.set(item.id,item)};
 try{collect((await graph("me/accounts",token,{fields,limit:"100"}) as {data?:Asset[]}).data)}catch{}
 for(const edge of ["owned_pages","client_pages"]){try{collect((await graph(`${BUSINESS_ID}/${edge}`,token,{fields,limit:"100"}) as {data?:Asset[]}).data)}catch{}}
 if(!found.size){try{collect(JSON.parse(storedJson||"[]") as Asset[])}catch{}}
 return [...found.values()];
}
async function collectPages(path:string,token:string,params:Record<string,string>){
 const items:unknown[]=[];let page=await graph(path,token,params),rounds=0;
 while(true){items.push(...(page.data||[]));if(!page.paging?.next||++rounds>=10)break;page=await graphUrl(page.paging.next)}
 return items;
}
function key(value?:string){if(!value)return "";try{const url=new URL(value);return `${url.hostname.replace(/^www\./,"")}${url.pathname.replace(/\/$/,"")}`.toLowerCase()}catch{return value.split("?")[0].replace(/\/$/,"").toLowerCase()}}
function tail(value?:string){return key(value).split("/").filter(Boolean).pop()||""}
function number(data:Insight[]|undefined,name:string){return Number(data?.find(item=>item.name===name)?.values?.[0]?.value||0)}
async function insight(id:string,token:string,metrics:string[]){
 try{return ((await graph(`${id}/insights`,token,{metric:metrics.join(",")}) as {data?:Insight[]}).data||[])}
 catch{const values:Insight[]=[];for(const metric of metrics){try{const result=await graph(`${id}/insights`,token,{metric}) as {data?:Insight[]};values.push(...(result.data||[]))}catch{}}return values}
}
async function resolveFacebookLink(link:string,assets:Asset[]){
 const objectId=tail(link);if(!objectId)return null;
 for(const asset of assets){const assetToken=asset.access_token||"";if(!assetToken)continue;try{
  const post=await graph(objectId,assetToken,{fields:"id,permalink_url,shares,comments.limit(0).summary(true),reactions.limit(0).summary(true)"}) as FacebookPost;
  if(post.id)return {id:post.id,url:post.permalink_url||link,interactions:Number(post.shares?.count||0)+Number(post.comments?.summary?.total_count||0)+Number(post.reactions?.summary?.total_count||0),token:assetToken} as FacebookMatch;
 }catch{}}
 return null;
}

export async function POST(request:Request){
 const user=await getChatGPTUser(),role=user?await getRole(user.email):null;if(!user||!role)return NextResponse.json({error:"Sign in required"},{status:401});
 const body=await request.json().catch(()=>null) as {posts?:RequestedPost[]}|null,requested=(body?.posts||[]).slice(0,500);
 const stored=await env.DB.prepare("SELECT encrypted_token AS encryptedToken, assets_json AS assetsJson FROM meta_connections ORDER BY id DESC LIMIT 1").first<{encryptedToken:string;assetsJson:string}>();
 if(!stored)return NextResponse.json({error:"Connect Meta first"},{status:409});
 try{
  const token=await decryptValue(stored.encryptedToken);
  const assets=await discoverAssets(token,stored.assetsJson);
  if(!assets.length)throw new Error("No Facebook Pages are assigned to this Meta system user");
  const facebook=new Map<string,FacebookMatch>(),instagram=new Map<string,{id:string;url:string;interactions:number;token:string}>();
  for(const asset of assets){
   const assetToken=asset.access_token||token;
   if(asset.id){const posts=await collectPages(`${asset.id}/posts`,assetToken,{fields:"id,permalink_url,shares,comments.limit(0).summary(true),reactions.limit(0).summary(true)",limit:"100"}) as FacebookPost[];for(const post of posts){const url=post.permalink_url||"",value={id:post.id,url,interactions:Number(post.shares?.count||0)+Number(post.comments?.summary?.total_count||0)+Number(post.reactions?.summary?.total_count||0),token:assetToken};facebook.set(key(url),value);facebook.set(tail(url),value)}}
   if(asset.instagram_business_account?.id){const posts=await collectPages(`${asset.instagram_business_account.id}/media`,assetToken,{fields:"id,permalink,like_count,comments_count",limit:"100"}) as InstagramPost[];for(const post of posts){const url=post.permalink||"",value={id:post.id,url,interactions:Number(post.like_count||0)+Number(post.comments_count||0),token:assetToken};instagram.set(key(url),value);instagram.set(tail(url),value)}}
  }
  const results:Record<string,Metric>={};
  for(const item of requested){let views=0,interactions=0,clicks=0;const matched:string[]=[];
   let fb=facebook.get(key(item.facebookPostLink))||facebook.get(tail(item.facebookPostLink));
   if(!fb&&item.facebookPostLink)fb=await resolveFacebookLink(item.facebookPostLink,assets)||undefined;
   if(fb&&item.facebookPostLink){const data=await insight(fb.id,fb.token,["post_impressions_unique","post_engaged_users","post_clicks"]);views+=number(data,"post_impressions_unique");interactions+=number(data,"post_engaged_users")||fb.interactions;clicks+=number(data,"post_clicks");matched.push("facebook")}
   const ig=instagram.get(key(item.instagramPostLink))||instagram.get(tail(item.instagramPostLink));if(ig&&item.instagramPostLink){const data=await insight(ig.id,ig.token,["views","reach","total_interactions"]);views+=number(data,"views")||number(data,"reach");interactions+=number(data,"total_interactions")||ig.interactions;matched.push("instagram")}
   results[String(item.row)]={views,interactions,clicks,matched};
  }
  return NextResponse.json({source:"meta",results},{headers:{"Cache-Control":"no-store"}});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Couldn’t load live post performance"},{status:502})}
}
