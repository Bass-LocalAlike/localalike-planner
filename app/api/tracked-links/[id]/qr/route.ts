import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {linkDb,trackingBaseUrl} from '@/lib/tracked-links';
import {linkQrPng} from '@/lib/link-qr';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await getChatGPTUser();if(!user)return NextResponse.json({error:'Sign in required'},{status:401});if(!(await pageAccess(user.email,'marketing.link_tracker')).view)return NextResponse.json({error:'Link Tracker access required'},{status:403});
 const id=Number((await params).id);if(!Number.isSafeInteger(id)||id<1)return NextResponse.json({error:'Invalid link'},{status:400});
 const link=await linkDb().prepare('SELECT slug FROM tracked_links WHERE id=?').bind(id).first<{slug:string}>();if(!link)return NextResponse.json({error:'Link not found'},{status:404});
 const query=new URL(request.url).searchParams,color=query.get('color')==='white'?'white':'black',background=query.get('background')==='transparent'?'transparent':'solid';
 const bytes=await linkQrPng(`${trackingBaseUrl()}/${link.slug}`,{color,background});
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store','Content-Disposition':`${query.get('download')==='1'?'attachment':'inline'}; filename="${link.slug}-${color}.png"`,'X-Content-Type-Options':'nosniff'}});
}
