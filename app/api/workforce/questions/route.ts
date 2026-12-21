import {shown} from '@/lib/shown-error';
import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {getRole} from '@/lib/access';
import {readRespondentQuestions,answerRespondentQuestion} from '@/lib/workforce/respondent';
const headers={'Cache-Control':'no-store'};
async function principal(){const user=await getChatGPTUser();return user&&await getRole(user.email)?user:null;}
export async function GET(){const user=await principal();if(!user)return NextResponse.json({error:'Company sign-in required.'},{status:401,headers});try{return NextResponse.json({questions:await readRespondentQuestions(user.email)},{headers});}catch{return NextResponse.json({error:'Questions could not be refreshed. Your saved answers are retained.'},{status:502,headers});}}
export async function POST(request:Request){const user=await principal();if(!user)return NextResponse.json({error:'Company sign-in required.'},{status:401,headers});if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'Use your question reply form in Planner.'},{status:403,headers});try{const raw=await request.text();if(raw.length>12000)return NextResponse.json({error:'Keep the response within the form limit.'},{status:413,headers});const body=JSON.parse(raw);return NextResponse.json(await answerRespondentQuestion(body,user.email),{headers});}catch(error){return NextResponse.json({error:error instanceof Error?shown(error):'Answer not confirmed. Retry the original response.'},{status:error instanceof Error&&'status' in error?Number(error.status):409,headers});}}
