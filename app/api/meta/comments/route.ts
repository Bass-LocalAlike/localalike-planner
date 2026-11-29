import { connectedPages } from "@/lib/meta/connections";
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { decryptValue } from "@/lib/secure-value";

const GRAPH="https://graph.facebook.com/v26.0",BUSINESS_ID="977019441021429";
type Asset={id?:string;name?:string;access_token?:string;instagram_business_account?:{id?:string;username?:string;name?:string}};
type Reply={id:string;message?:string;text?:string;created_time?:string;timestamp?:string;from?:{name?:string};username?:string};
type CommentItem={id:string;platform:"facebook"|"instagram";assetId:string;message:string;author:string;createdAt:string;postId:string;postCaption:string;postUrl:string;thumbnail:string;accountName:string;replies:Reply[]};
type FacebookComment={id:string;message?:string;created_time?:string;from?:{name?:string};comments?:{data?:Reply[]}};
type FacebookPost={id:string;message?:string;permalink_url?:string;full_picture?:string;comments?:{data?:FacebookComment[]}};
type InstagramComment={id:string;text?:string;timestamp?:string;username?:string;replies?:{data?:Reply[]}};
type InstagramPost={id:string;caption?:string;permalink?:string;media_url?:string;thumbnail_url?:string;comments?:{data?:InstagramComment[]}};

async function graph(path:string,token:string,params:Record<string,string>={}){const url=new URL(`${GRAPH}/${path}`);Object.entries(params).forEach(([key,value])=>url.searchParams.set(key,value));url.searchParams.set("access_token",token);const response=await fetch(url,{cache:"no-store"}),body=await response.json() as {data?:unknown[];error?:{message?:string}};if(!response.ok)throw new Error(body.error?.message||"Meta request failed");return body}
async function assets(token:string,storedJson:string){const found=new Map<string,Asset>();try{for(const item of JSON.parse(storedJson||"[]") as Asset[])if(item.id)found.set(item.id,item)}catch{}for(const path of ["me/accounts",`${BUSINESS_ID}/owned_pages`,`${BUSINESS_ID}/client_pages`]){try{const result=await graph(path,token,{fields:"id,name,access_token,instagram_business_account{id,username,name}",limit:"100"}) as {data?:Asset[]};for(const item of result.data||[])if(item.id)found.set(item.id,{...found.get(item.id),...item})}catch{}}return [...found.values()]}
async function connection(){const stored=await env.DB!.prepare("SELECT encrypted_token AS encryptedToken, assets_json AS assetsJson FROM meta_connections ORDER BY CASE WHEN token_type LIKE 'page:%' THEN 1 ELSE 0 END, id DESC LIMIT 1").first<{encryptedToken:string;assetsJson:string}>();if(!stored)throw new Error("Connect Meta first");return {token:await decryptValue(stored.encryptedToken),assets:await connectedPages()}}

export async function GET(){
 const user=await getChatGPTUser(),permission=user?await pageAccess(user.email,"marketing.comments"):null;if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!permission?.view)return NextResponse.json({error:"Comments access required"},{status:403});
 try{const connected=await connection(),comments:CommentItem[]=[],warnings:string[]=[];
  for(const asset of connected.assets){const token=asset.access_token||connected.token;
   if(asset.id)try{const result=await graph(`${asset.id}/published_posts`,token,{fields:"id,message,created_time,permalink_url,full_picture,comments.limit(50){id,message,created_time,from{id,name},comments.limit(20){id,message,created_time,from{id,name}}}",limit:"40"}) as {data?:FacebookPost[]};for(const post of result.data||[])for(const comment of post.comments?.data||[])comments.push({id:comment.id,platform:"facebook",assetId:asset.id!,message:comment.message||"",author:comment.from?.name||"Facebook user",createdAt:comment.created_time||"",postId:post.id,postCaption:post.message||"Facebook post",postUrl:post.permalink_url||"",thumbnail:post.full_picture||"",accountName:asset.name||"Facebook",replies:comment.comments?.data||[]})}catch(error){warnings.push(`Facebook: ${error instanceof Error?error.message:"Comments unavailable"}`)}
   const ig=asset.instagram_business_account;if(ig?.id&&asset.id)try{const result=await graph(`${ig.id}/media`,token,{fields:"id,caption,permalink,media_url,thumbnail_url,timestamp,comments.limit(50){id,text,timestamp,username,replies.limit(20){id,text,timestamp,username}}",limit:"40"}) as {data?:InstagramPost[]};for(const post of result.data||[])for(const comment of post.comments?.data||[])comments.push({id:comment.id,platform:"instagram",assetId:asset.id!,message:comment.text||"",author:comment.username?`@${comment.username}`:"Instagram user",createdAt:comment.timestamp||"",postId:post.id,postCaption:post.caption||"Instagram post",postUrl:post.permalink||"",thumbnail:post.thumbnail_url||post.media_url||"",accountName:ig.username?`@${ig.username}`:ig.name||"Instagram",replies:comment.replies?.data||[]})}catch(error){warnings.push(`Instagram: ${error instanceof Error?error.message:"Comments unavailable"}`)}
  }
  comments.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));return NextResponse.json({comments,warnings:[...new Set(warnings)],refreshedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store, no-cache, must-revalidate"}})
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Couldn’t load Meta comments"},{status:502})}
}

export async function POST(request:Request){
 const user=await getChatGPTUser(),permission=user?await pageAccess(user.email,"marketing.comments"):null;if(!user)return NextResponse.json({error:"Sign in required"},{status:401});if(!permission?.edit)return NextResponse.json({error:"Comments are read only for your account"},{status:403});
 const body=await request.json().catch(()=>null) as {platform?:string;assetId?:string;commentId?:string;message?:string}|null,commentId=body?.commentId?.trim()||"",assetId=body?.assetId?.trim()||"",message=body?.message?.trim()||"";if(!commentId||!assetId||!message)return NextResponse.json({error:"Comment, account, and reply are required"},{status:400});if(message.length>8000)return NextResponse.json({error:"Reply is too long"},{status:400});
 try{const connected=await connection(),asset=connected.assets.find(item=>item.id===assetId);if(!asset)throw new Error("The Page connected to this comment is no longer assigned");const token=asset.access_token||connected.token,path=body?.platform==="instagram"?`${commentId}/replies`:`${commentId}/comments`,url=new URL(`${GRAPH}/${path}`);url.searchParams.set("access_token",token);const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({message}),cache:"no-store"}),result=await response.json() as {id?:string;error?:{message?:string}};if(!response.ok||!result.id)throw new Error(result.error?.message||"Meta did not accept the reply");return NextResponse.json({ok:true,id:result.id,accountName:body?.platform==="instagram"?(asset.instagram_business_account?.username?`@${asset.instagram_business_account.username}`:asset.instagram_business_account?.name):asset.name})
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Couldn’t publish reply"},{status:502})}
}
