import {handlers,googleAuthConfigured} from '@/lib/auth/google';
import {isCustomerAnswer} from '@/lib/website/google-login';
import {GET as finishCustomerSignIn} from '@/app/api/site/google/route';
import {passOn} from '@/lib/website/hosts';
import type {NextRequest} from 'next/server';
export const runtime='nodejs';
function unavailable(){return Response.json({error:'Google sign-in is awaiting configuration.'},{status:503,headers:{'Cache-Control':'no-store'}});}
// Website customers share this return address. They get a My trips sign-in only, never a Planner session.
export async function GET(request:NextRequest){if(isCustomerAnswer(request))return finishCustomerSignIn(request);
 // An answer for a sign-in that began on the back office or www2 goes back there, where its cookies are.
 if(new URL(request.url).pathname==='/api/auth/callback/google'){const moved=passOn(request,/authjs\.(state|pkce\.code_verifier)=/);if(moved)return moved;}
 return googleAuthConfigured()?handlers.GET(request):unavailable();}
export async function POST(request:NextRequest){return googleAuthConfigured()?handlers.POST(request):unavailable();}
