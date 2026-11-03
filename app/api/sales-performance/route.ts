import {GET as masterGet} from '@/app/api/sales-master/route';import {NextResponse} from 'next/server';
export async function GET(request:Request){const url=new URL(request.url);url.pathname='/api/sales-master';url.search='?module=performance';return masterGet(new Request(url,request));}
export async function PATCH(){return NextResponse.json({error:'The old target writer is disabled. Manage approved targets in the new master TARGETS tab.'},{status:409});}
