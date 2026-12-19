import {handlers,googleAuthConfigured} from '@/lib/auth/google';
import {isCustomerAnswer} from '@/lib/website/google-login';
import {GET as finishCustomerSignIn} from '@/app/api/site/google/route';
import type {NextRequest} from 'next/server';
export const runtime='nodejs';
function unavailable(){return Response.json({error:'Google sign-in is awaiting configuration.'},{status:503,headers:{'Cache-Control':'no-store'}});}
// Website customers share this return address. They get a My trips sign-in only, never a Planner session.
export async function GET(request:NextRequest){if(isCustomerAnswer(request))return finishCustomerSignIn(request);return googleAuthConfigured()?handlers.GET(request):unavailable();}
export async function POST(request:NextRequest){return googleAuthConfigured()?handlers.POST(request):unavailable();}
