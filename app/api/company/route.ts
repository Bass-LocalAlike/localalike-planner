import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {directProjects,pageAccess,getRole,canManageRoles} from '@/lib/access';
import {COMPANY_MODULES} from '@/lib/company/modules';
import {companyRecords,saveCompany,CompanyError} from '@/lib/company/store';
import {companySources} from '@/lib/company/sources';
const headers={'Cache-Control':'no-store'};
async function context(request:Request,write=false){const user=await getChatGPTUser();if(!user)throw new CompanyError('Sign in required.',401);const moduleKey=new URL(request.url).searchParams.get('module')||'',config=COMPANY_MODULES[moduleKey];if(!Object.hasOwn(COMPANY_MODULES,moduleKey)||!config)throw new CompanyError('Unknown workspace.',404);const permission=await pageAccess(user.email,config.key);if(write?(!permission.edit||config.readOnly):!permission.view)throw new CompanyError('This workspace is not available for your account.',403);return {user,module:moduleKey,permission,manager:canManageRoles(await getRole(user.email))};}
const failure=(e:unknown)=>NextResponse.json({error:e instanceof CompanyError?e.message:'Company workspace unavailable.'},{status:e instanceof CompanyError?e.status:502,headers});
export async function GET(request:Request){try{const c=await context(request);if(new URL(request.url).searchParams.get('sources')==='1')return NextResponse.json({sources:await companySources(c.module)},{headers});return NextResponse.json({records:await companyRecords(c.module,c.user.email),canEdit:c.permission.edit&&!COMPANY_MODULES[c.module].readOnly,canApprove:c.manager,actor:c.user.email,observedAt:new Date().toISOString()},{headers});}catch(e){return failure(e);}}
export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)throw new CompanyError('Open this action from Planner.',403);const c=await context(request,true);const body=await request.json() as Record<string,unknown>;return NextResponse.json({item:await saveCompany(c.module,body,c.user.email,c.manager,await directProjects(c.user.email))},{headers});}catch(e){return failure(e);}}
