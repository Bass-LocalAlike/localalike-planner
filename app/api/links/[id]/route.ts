import {NextResponse} from 'next/server';
import {rangeOf} from '@/lib/links/model';
import {analytics,history} from '@/lib/links/store';
import {linkActor,linkFailure,noStore as headers} from '@/lib/links/actor';

/** Analytics and history of one link, for its owner only. Anyone else gets the same answer as for a link that does not exist. */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const owner=await linkActor(),id=Number((await params).id),query=new URL(request.url).searchParams;
 if(query.get('view')==='history')return NextResponse.json({history:await history(owner,id)},{headers});
 return NextResponse.json(await analytics(owner,id,rangeOf({range:query.get('range'),from:query.get('from'),to:query.get('to')})),{headers});
}catch(error){return linkFailure(error);}}
