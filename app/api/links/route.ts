import {NextResponse} from 'next/server';
import {getRole} from '@/lib/access';
import {linkActor,linkFailure,noStore,sameOrigin} from '@/lib/links/actor';
import {availableLinkAssociations} from '@/lib/link-association-source';
import {chooseLinkAssociation} from '@/lib/link-associations';
import {trackingBaseUrl} from '@/lib/tracked-links';
import {aliasState,assignOwner,bulk,categories,createLink,LinkError,listOwn,orderCategories,removeCategory,saveCategory,unresolved,updateLink} from '@/lib/links/store';

const headers=noStore,fail=linkFailure;
async function library(owner:string){const [links,list]=await Promise.all([listOwn(owner),categories(owner)]);return {baseUrl:trackingBaseUrl(),links,categories:list};}

export async function GET(request:Request){try{
 const owner=await linkActor(),query=new URL(request.url).searchParams;
 if(query.get('mode')==='alias')return NextResponse.json(await aliasState(query.get('value')||''),{headers});
 if(query.get('mode')==='associations')return NextResponse.json({choices:await availableLinkAssociations(owner)},{headers});
 if(query.get('mode')==='unresolved'){if(await getRole(owner)!=='owner')throw new LinkError('Only the Owner account can reconcile links.',403);return NextResponse.json({links:await unresolved()},{headers});}
 const data=await library(owner);
 return NextResponse.json({...data,unresolved:await getRole(owner)==='owner'?(await unresolved()).length:0},{headers});
}catch(error){return fail(error);}}

export async function POST(request:Request){try{
 sameOrigin(request);const owner=await linkActor(),body=await request.json() as Record<string,unknown>;
 const wantsRecord=!!body.associationId&&body.associationType&&body.associationType!=='none';
 let association=null;if(wantsRecord){const choices=await availableLinkAssociations(owner);try{association=chooseLinkAssociation(body,choices);}catch(error){throw new LinkError(error instanceof Error?error.message:'Choose a record you can open.',400);}}
 const {link,created}=await createLink(owner,body,association);
 return NextResponse.json({...await library(owner),createdLink:link},{status:created?201:200,headers});
}catch(error){return fail(error);}}

export async function PATCH(request:Request){try{
 sameOrigin(request);const owner=await linkActor(),body=await request.json() as Record<string,unknown>;
 let saved;
 if(body.action==='category')await saveCategory(owner,(body.category||{}) as Record<string,unknown>);
 else if(body.action==='removeCategory')await removeCategory(owner,String(body.id||''));
 else if(body.action==='orderCategories')await orderCategories(owner,body.ids);
 else if(body.action==='bulk')await bulk(owner,body.ids,body as Record<string,unknown>);
 else if(body.action==='assign'){if(await getRole(owner)!=='owner')throw new LinkError('Only the Owner account can reconcile links.',403);await assignOwner(Number(body.id),String(body.email||''),owner);}
 else saved=await updateLink(owner,Number(body.id),body);
 return NextResponse.json({...await library(owner),saved},{headers});
}catch(error){return fail(error);}}
