import {connectedPages,graph as metaGraph,requireAnalytics,analyticsReader} from './connections';
export function socialLink(raw:unknown){
 try{const url=new URL(String(raw||''));if(url.protocol!=='https:'&&url.protocol!=='http:')return null;if(url.username||url.password||url.port)return null;const host=url.hostname.toLowerCase().replace(/^(www\.|m\.|mbasic\.)/,'');if(host==='facebook.com'||host==='fb.com')return {platform:'facebook' as const,url};if(host==='instagram.com')return {platform:'instagram' as const,url};}catch{}return null;
}
export {metricKind} from '../kpi/meta-support';
export function canonical(raw:string){const link=socialLink(raw);if(!link)return '';const {url}=link;const path=url.pathname.replace(/\/+$/,'');if(link.platform==='instagram')return `instagram:${path.replace('/reels/','/reel/')}`;const parts=path.split('/').filter(Boolean),marker=parts.findIndex(s=>['posts','videos','reel','reels'].includes(s));const id=url.searchParams.get('story_fbid')||url.searchParams.get('v')||url.searchParams.get('fbid')||(marker>=0?parts[marker+1]:/^pfbid/.test(parts[0]||'')?parts[0]:'');return id?`facebook:${id}`:`facebook:${path}`;}
// Resolve public Facebook share redirects without sending any Page token or cookies.
export async function resolveSocialLink(raw:string){
 let link=socialLink(raw);if(!link)throw new Error('Use a full Facebook or Instagram post URL. Other platforms remain manual.');
 for(let n=0;link.platform==='facebook'&&/^\/share\//.test(link.url.pathname)&&n<3;n++){
  const target=new URL(link.url);target.protocol='https:';
  const response=await fetch(target,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{'User-Agent':'Mozilla/5.0 (compatible; LocalAlikeLinkResolver/1.0)'}});
  const location=response.headers.get('location');if(!location)throw new Error('Facebook could not expand this share link. Open the post and copy its permanent URL.');
  let next=new URL(location,target);if(next.pathname.startsWith('/login')&&next.searchParams.get('next'))next=new URL(next.searchParams.get('next')!,next);
  const resolved=socialLink(next.href);if(!resolved||resolved.platform!=='facebook')throw new Error('Facebook share link redirected outside Facebook. Use the permanent post URL.');link=resolved;
 }
 if(/^\/share\//.test(link.url.pathname))throw new Error('Use the permanent Facebook post URL; this share link could not be expanded.');
 return link;
}
export type MetaReadContext={pages:Awaited<ReturnType<typeof connectedPages>>;graph:typeof metaGraph;links:Map<string,Promise<Awaited<ReturnType<typeof resolveSocialLink>>>>};
export async function metaReadContext():Promise<MetaReadContext>{await requireAnalytics();const read=analyticsReader();const pending=new Map<string,ReturnType<typeof metaGraph>>();return {pages:await connectedPages(),links:new Map(),graph:(path,token,params={})=>{const key=JSON.stringify([path,token,params]);let result=pending.get(key);if(!result){result=read(path,token,params);pending.set(key,result);}return result;}};}
export async function linkedPost(raw:string,metric:string|null,context?:MetaReadContext,known?:{pageId:string;postId:string}){
 const graph=context?.graph||metaGraph;
 let resolved=context?.links.get(raw);if(!resolved){resolved=resolveSocialLink(raw);context?.links.set(raw,resolved);}const link=await resolved;raw=link.url.href;
 const availablePages=context?.pages||await connectedPages(),pages=known?[...availablePages.filter(p=>p.id===known.pageId),...availablePages.filter(p=>p.id!==known.pageId)]:availablePages;let match:any=null,page:any=null;const expiredPages=new Set<string>();
 const segments=link.url.pathname.split('/').filter(Boolean),pageUrl=link.platform==='facebook'&&(segments.length===1&&!['watch','reel','stories','share','photo','photo.php','permalink.php','story.php','login','unsupportedbrowser'].includes(segments[0])&&!/^pfbid/.test(segments[0])&&!link.url.searchParams.has('fbid')&&!link.url.searchParams.has('story_fbid')||link.url.pathname==='/profile.php'&&!!link.url.searchParams.get('id'));
 // Instagram account totals are available only for an authorized professional account.
 if(link.platform==='instagram'&&segments.length===1&&!['p','reel','reels','stories','explore','accounts','direct'].includes(segments[0])){
  if(metric!=='followers')throw new Error('Use Followers for an Instagram account link. Post metrics require a permanent post link.');
  let expired=false;
  for(const asset of pages){const account=asset.instagram_business_account;if(!account?.id)continue;
   try{const profile=await graph(account.id,asset.access_token!,{fields:'id,username,name,followers_count'});if(String(profile.username||'').toLowerCase()!==segments[0].toLowerCase())continue;
    if(typeof profile.followers_count!=='number'||!Number.isFinite(profile.followers_count))throw new Error('Instagram follower count is unavailable for this connected account.');
    return {pageId:asset.id,pageName:profile.name||profile.username||asset.name,postId:String(profile.id||account.id),platform:'instagram' as const,url:`https://www.instagram.com/${profile.username}/`,publishedAt:null,metric:'followers',metricName:'followers_count',actual:profile.followers_count,syncedAt:new Date().toISOString(),kind:'page' as const};
   }catch(e){if(e instanceof Error&&/unavailable/.test(e.message))throw e;expired=expired||e instanceof Error&&/expired|revoked/.test(e.message);}
  }
  throw new Error(expired?'Instagram authorization expired. Reconnect the account in Connections.':'This Instagram profile is not an authorized connected professional account. Keep manual reporting or connect its Facebook Page in Connections.');
 }
 if(pageUrl){
  if(!['followers','pageLikes'].includes(metric||''))throw new Error('This is a Facebook Page link. Use Followers or Page likes as the metric; post metrics require a published post link.');
  let expired=false;
  for(const asset of pages){try{const profile=await graph(asset.id,asset.access_token!,{fields:`id,name,username,link,${metric==='followers'?'followers_count':'fan_count'}`}
),target=link.url.searchParams.get('id')||segments[0],profileLink=socialLink(profile.link),handle=profileLink?.url.pathname.replace(/^\/|\/$/g,'');if(target!==asset.id&&target.toLowerCase()!==handle?.toLowerCase()&&target.toLowerCase()!==String(profile.username||'').toLowerCase()){let resolvedId='';try{resolvedId=String((await graph(target,asset.access_token!,{fields:'id'})).id||'');}catch{}if(resolvedId!==asset.id)continue;}const actual=metric==='followers'?profile.followers_count:profile.fan_count;if(typeof actual!=='number'||!Number.isFinite(actual))throw new Error('Requested Page metric unavailable.');return {pageId:asset.id,pageName:profile.name,postId:asset.id,platform:'facebook' as const,url:`https://www.facebook.com/${asset.id}`,publishedAt:null,metric:metric!,metricName:metric==='followers'?'followers_count':'fan_count',actual,syncedAt:new Date().toISOString(),kind:'page' as const};}catch(e){if(e instanceof Error&&e.message.includes('unavailable'))throw e;expired=expired||e instanceof Error&&/expired|revoked/.test(e.message);}}
  throw new Error(expired?'Meta authorization expired or was revoked for a connected Page. Reauthorize it in Connections and retry.':'Page link did not match an authorized connected Facebook Page.');
 }
 if(metric==='followers'||metric==='pageLikes')throw new Error('Followers require an authorized account link; Page likes require a Facebook Page link. Post links cannot report account totals.');
 for(const asset of pages){
  const token=asset.access_token!;
  if(link.platform==='facebook'){
   const segments=link.url.pathname.split('/').filter(Boolean),marker=segments.findIndex(s=>['posts','videos','reel','reels'].includes(s)),id=link.url.searchParams.get('story_fbid')||link.url.searchParams.get('v')||link.url.searchParams.get('fbid')||(marker>=0?segments[marker+1]:/^pfbid/.test(segments[0]||'')?segments[0]:'');
   let photoStory='';if(link.url.searchParams.has('fbid')&&id)try{const photo=await graph(id,token,{fields:'id,page_story_id'});photoStory=String(photo.page_story_id||'');}catch{}
   const candidates=[...(photoStory?[photoStory.includes('_')?photoStory:`${asset.id}_${photoStory}`]:[]),...(known?.pageId===asset.id?[known.postId]:[]),...(id?[`${asset.id}_${id}`,id]:[])];
   for(const candidate of candidates){try{const post=await graph(candidate,token,{fields:'id,from{id},permalink_url,created_time,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares'});if(post.from?.id===asset.id||String(post.id).startsWith(asset.id+'_')){match=post;page=asset;break}}catch(e){if(e instanceof Error&&/expired|revoked/.test(e.message))expiredPages.add(asset.name||asset.id);}}
   if(!match){let after='';for(let n=0;n<2;n++){let result:any;try{result=await graph(`${asset.id}/published_posts`,token,{fields:'id,permalink_url,created_time,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares',limit:'100',...(after?{after}:{})})}catch(e){if(e instanceof Error&&/expired|revoked/.test(e.message))expiredPages.add(asset.name||asset.id);break}match=result.data?.find((post:any)=>canonical(post.permalink_url||'')===canonical(raw));if(match){page=asset;break}after=result.paging?.cursors?.after;if(!result.paging?.next||!after)break}}
   // A Reel URL identifies a video. Insights belong to the publishing Page's
   // story, whose permalink can contain an entirely different opaque ID.
   const videoLink=['reel','reels','videos'].includes(segments[marker])||link.url.searchParams.has('v');
   if(!match&&metric==='views'&&videoLink&&id&&/^\d+$/.test(id)){
    let after='';
    for(let n=0;n<2;n++){
     let result;
     try{
      result=await graph(`${asset.id}/published_posts`,token,{
       fields:'id,created_time,permalink_url,attachments{target,media_type}',
       limit:'100',...(after?{after}:{})
      });
     }catch(e){
      if(e instanceof Error&&/expired|revoked/.test(e.message))expiredPages.add(asset.name||asset.id);
      break;
     }
     const exact=result.data?.filter((post:any)=>{
      const media=post.attachments?.data;
      return String(post.id).startsWith(asset.id+'_')&&media?.length===1&&
       media[0]?.media_type==='video'&&media[0]?.target?.id===id;
     })||[];
     if(exact.length>1)throw new Error('Multiple published posts reference this video. Use the specific Page post permalink.');
     if(exact.length===1){match=exact[0];page=asset;break}
     after=result.paging?.cursors?.after;
     if(!result.paging?.next||!after)break;
    }
   }
  }else if(asset.instagram_business_account?.id){let after='';for(let n=0;n<2;n++){let result:any;try{result=await graph(`${asset.instagram_business_account.id}/media`,token,{fields:'id,permalink,timestamp,like_count,comments_count,media_type',limit:'100',...(after?{after}:{})})}catch(e){if(e instanceof Error&&/expired|revoked/.test(e.message))expiredPages.add(asset.name||asset.id);break}match=result.data?.find((post:any)=>canonical(post.permalink||'')===canonical(raw));if(match){page=asset;break}after=result.paging?.cursors?.after;if(!result.paging?.next||!after)break}}
  if(match)break;
 }
 if(!match||!page)throw new Error(expiredPages.size?`Meta authorization expired or was revoked for ${[...expiredPages].join(', ')}. Reauthorize the Page in Connections, then retry.`:'Post not matched to an authorized connected Page. Use its full permanent post link; no title or date guesses are used.');
 let actual:number|null=null,metricName='';const value=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const likes=value(link.platform==='facebook'?match.reactions?.summary?.total_count:match.like_count),comments=value(link.platform==='facebook'?match.comments?.summary?.total_count:match.comments_count),shares=value(match.shares?.count);
 if(metric==='interactions'&&link.platform==='facebook'&&likes!==null&&comments!==null&&shares!==null){actual=likes+comments+shares;metricName='reactions + comments + shares';}
 if(metric==='likes')actual=likes;if(metric==='comments')actual=comments;if(metric==='shares'&&link.platform==='facebook')actual=shares;
 const names=link.platform==='instagram'?({views:['views'],reach:['reach'],saves:['saved'],interactions:['total_interactions']} as Record<string,string[]>):({views:['post_media_view'],reach:['post_total_media_view_unique']} as Record<string,string[]>);
 for(const name of names[metric||'']||[]){try{const data=await graph(`${match.id}/insights`,page.access_token!,{metric:name}),v=data.data?.find((row:any)=>row.name===name),number=value(v?.total_value?.value??v?.values?.[0]?.value);if(number!==null){actual=number;metricName=name;break}}catch(e){if(e instanceof Error&&/expired|revoked/.test(e.message))throw e;}}
 // Missing metrics stay unavailable. No impressions-to-views or reach-to-views substitution.
 if(metric&&actual===null)throw new Error(`Meta did not return ${metric} for this post. Keep manual reporting or select an available metric.`);
 return {pageId:page.id,pageName:page.name,postId:String(match.id),kind:'post' as const,platform:link.platform,url:match.permalink_url||match.permalink||raw,publishedAt:match.created_time||match.timestamp||null,metric:metric||'publication',metricName:metricName||metric,actual,syncedAt:new Date().toISOString()};
}
