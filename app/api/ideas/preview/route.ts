import {NextResponse} from 'next/server';
import {access,failure,headers,IdeaError} from '@/lib/ideas/server';
import {linkPreview,publicHttps} from '@/lib/ideas/link-preview';

/** Title and description for a link card. Runs only when the person adds a link; a site without a preview gets a plain card. */
export async function POST(request:Request){try{
 await access(request,true);const body=await request.json() as {url?:string},url=String(body.url||'').trim();
 if(!/^https?:\/\/[^\s<>"']{3,1900}$/i.test(url))throw new IdeaError('Links must start with http or https.');
 const host=(()=>{try{return new URL(url).hostname.replace(/^www\./,'');}catch{return '';}})();
 const preview=publicHttps(url)?await linkPreview(url):null;
 return NextResponse.json({url,host,title:preview?.title||'',description:preview?.description||'',site:preview?.site||''},{headers});
}catch(e){const f=failure(e,'The link could not be read.');return NextResponse.json({error:f.message},{status:f.status,headers});}}
