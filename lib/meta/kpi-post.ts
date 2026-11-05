import {connectedPages,graph} from './connections';
export function socialLink(raw:unknown){
 try{const url=new URL(String(raw||''));if(url.protocol!=='https:'&&url.protocol!=='http:')return null;if(url.username||url.password||url.port)return null;const host=url.hostname.toLowerCase().replace(/^(www\.|m\.|mbasic\.)/,'');if(host==='facebook.com'||host==='fb.com')return {platform:'facebook' as const,url};if(host==='instagram.com')return {platform:'instagram' as const,url};}catch{}return null;
}
export function metricKind(raw:unknown){const name=String(raw||'').trim().toLowerCase();return ({views:'views','video views':'views',view:'views',engagement:'interactions',engagements:'interactions',interactions:'interactions',likes:'likes',reactions:'likes',comments:'comments',shares:'shares',saves:'saves',reach:'reach'} as Record<string,string>)[name]||null;}
export function canonical(raw:string){const link=socialLink(raw);if(!link)return '';const {url}=link;const path=url.pathname.replace(/\/+$/,'');if(link.platform==='instagram')return `instagram:${path.replace('/reels/','/reel/')}`;const parts=path.split('/').filter(Boolean),marker=parts.findIndex(s=>['posts','videos','reel','reels'].includes(s));const id=url.searchParams.get('story_fbid')||url.searchParams.get('v')||(marker>=0?parts[marker+1]:'');return id?`facebook:${id}`:`facebook:${path}`;}
// Resolve public Facebook share redirects without sending any Page token or cookies.
export async function resolveSocialLink(raw:string){
 let link=socialLink(raw);if(!link)throw new Error('Use a full Facebook or Instagram post URL. Other platforms remain manual.');
 for(let n=0;link.platform==='facebook'&&/^\/share\//.test(link.url.pathname)&&n<3;n++){
  const target=new URL(link.url);target.protocol='https:';
  const response=await fetch(target,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(8000)});
  const location=response.headers.get('location');if(!location)throw new Error('Facebook could not expand this share link. Open the post and copy its permanent URL.');
  let next=new URL(location,target);if(next.pathname.startsWith('/login')&&next.searchParams.get('next'))next=new URL(next.searchParams.get('next')!,next);
  const resolved=socialLink(next.href);if(!resolved||resolved.platform!=='facebook')throw new Error('Facebook share link redirected outside Facebook. Use the permanent post URL.');link=resolved;
 }
 if(/^\/share\//.test(link.url.pathname))throw new Error('Use the permanent Facebook post URL; this share link could not be expanded.');
 return link;
}
export async function linkedPost(raw:string,metric:string|null){
 const link=await resolveSocialLink(raw);raw=link.url.href;
 const pages=await connectedPages();let match:any=null,page:any=null;
 for(const asset of pages){
  const token=asset.access_token!;
  if(link.platform==='facebook'){
   const segments=link.url.pathname.split('/').filter(Boolean),marker=segments.findIndex(s=>['posts','videos','reel','reels'].includes(s)),id=link.url.searchParams.get('story_fbid')||link.url.searchParams.get('v')||(marker>=0?segments[marker+1]:'');
   const candidates=id?[`${asset.id}_${id}`,id]:[];
   for(const candidate of candidates){try{const post=await graph(candidate,token,{fields:'id,from{id},permalink_url,created_time,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares'});if(post.from?.id===asset.id||String(post.id).startsWith(asset.id+'_')){match=post;page=asset;break}}catch{}}
   if(!match){let after='';for(let n=0;n<2;n++){let result:any;try{result=await graph(`${asset.id}/published_posts`,token,{fields:'id,permalink_url,created_time,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares',limit:'100',...(after?{after}:{})})}catch{break}match=result.data?.find((post:any)=>canonical(post.permalink_url||'')===canonical(raw));if(match){page=asset;break}after=result.paging?.cursors?.after;if(!result.paging?.next||!after)break}}
  }else if(asset.instagram_business_account?.id){let after='';for(let n=0;n<2;n++){let result:any;try{result=await graph(`${asset.instagram_business_account.id}/media`,token,{fields:'id,permalink,timestamp,like_count,comments_count,media_type',limit:'100',...(after?{after}:{})})}catch{break}match=result.data?.find((post:any)=>canonical(post.permalink||'')===canonical(raw));if(match){page=asset;break}after=result.paging?.cursors?.after;if(!result.paging?.next||!after)break}}
  if(match)break;
 }
 if(!match||!page)throw new Error('Post not matched to an authorized connected Page. Use its full permanent post link; no title or date guesses are used.');
 let actual:number|null=null,metricName='';const value=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const likes=value(link.platform==='facebook'?match.reactions?.summary?.total_count:match.like_count),comments=value(link.platform==='facebook'?match.comments?.summary?.total_count:match.comments_count),shares=value(match.shares?.count);
 if(metric==='interactions'&&link.platform==='facebook'&&likes!==null&&comments!==null&&shares!==null){actual=likes+comments+shares;metricName='reactions + comments + shares';}
 if(metric==='likes')actual=likes;if(metric==='comments')actual=comments;if(metric==='shares'&&link.platform==='facebook')actual=shares;
 const names=link.platform==='instagram'?({views:['views'],reach:['reach'],saves:['saved'],interactions:['total_interactions']} as Record<string,string[]>):({views:['post_media_view'],reach:['post_total_media_view_unique']} as Record<string,string[]>);
 for(const name of names[metric||'']||[]){try{const data=await graph(`${match.id}/insights`,page.access_token!,{metric:name}),v=data.data?.find((row:any)=>row.name===name),number=value(v?.total_value?.value??v?.values?.[0]?.value);if(number!==null){actual=number;metricName=name;break}}catch{}}
 // Missing metrics stay unavailable. No impressions-to-views or reach-to-views substitution.
 if(metric&&actual===null)throw new Error(`Meta did not return ${metric} for this post. Keep manual reporting or select an available metric.`);
 return {pageId:page.id,pageName:page.name,postId:String(match.id),platform:link.platform,url:match.permalink_url||match.permalink||raw,publishedAt:match.created_time||match.timestamp||null,metric:metric||'publication',metricName:metricName||metric,actual,syncedAt:new Date().toISOString()};
}
