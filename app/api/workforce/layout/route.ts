import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess,OWNER_EMAIL} from '@/lib/access';
import {LayoutError,readOfficeLayout,saveOfficeLayout} from '@/lib/workforce/office-layout-store';
const headers={'Cache-Control':'no-store'};
async function access(){const user=await getChatGPTUser();if(!user)throw new LayoutError('Sign in required.',401);if(!(await pageAccess(user.email,'marketing.tasks')).view)throw new LayoutError('Office access required.',403);return user;}
function failure(error:unknown){return NextResponse.json({error:error instanceof LayoutError?error.message:error instanceof SyntaxError?'Invalid layout request.':'Office layout storage is unavailable. Try again.'},{status:error instanceof LayoutError?error.status:error instanceof SyntaxError?400:503,headers});}
export async function GET(){try{await access();return NextResponse.json(await readOfficeLayout(),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const user=await access();if(user.email.trim().toLowerCase()!==OWNER_EMAIL)throw new LayoutError('Only the office owner can change the shared layout.',403);if(request.headers.get('origin')!==new URL(request.url).origin)throw new LayoutError('Open the editor from Planner.',403);if(!request.headers.get('content-type')?.includes('application/json'))throw new LayoutError('JSON required.',415);const text=await request.text();if(text.length>18000)throw new LayoutError('Office layout is too large.',413);return NextResponse.json(await saveOfficeLayout(user.email,JSON.parse(text)),{headers});}catch(error){return failure(error);}}
