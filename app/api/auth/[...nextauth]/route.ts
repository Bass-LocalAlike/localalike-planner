import {handlers,googleAuthConfigured} from '@/lib/auth/google';
import type {NextRequest} from 'next/server';
export const runtime='nodejs';
function unavailable(){return Response.json({error:'Google sign-in is awaiting configuration.'},{status:503,headers:{'Cache-Control':'no-store'}});}
export async function GET(request:NextRequest){return googleAuthConfigured()?handlers.GET(request):unavailable();}
export async function POST(request:NextRequest){return googleAuthConfigured()?handlers.POST(request):unavailable();}
