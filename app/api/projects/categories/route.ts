import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {canManageRoles,getProjectScope,getRole,pageAccess} from '@/lib/access';
import {shown} from '@/lib/shown-error';

// Project categories from a department's Projects page: list them, add one, or change a category's icon.
// Internal staff who can edit projects may add a category; icons, names and archiving stay with company admins.
// An account limited to selected projects (an outside account) only picks from the existing categories: it gets their names to choose from,
// never the add control, the archived ones or the record of who changed the list.
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
class CategoryError extends Error{constructor(message:string,public status:number){super(message);}}
async function access(){
 const user=await getChatGPTUser();if(!user)throw new CategoryError('Sign in required.',401);
 const [marketing,organization,role,scope]=await Promise.all([pageAccess(user.email,'marketing.projects'),pageAccess(user.email,'workspace.projects'),getRole(user.email),getProjectScope(user.email)]);
 if(!marketing.view&&!organization.view)throw new CategoryError('Project access required.',403);
 const internal=scope===null;
 return {user,internal,canAdd:internal&&(marketing.edit||organization.edit),admin:internal&&canManageRoles(role)};
}
const failed=(e:unknown)=>NextResponse.json({error:e instanceof CategoryError?e.message:e instanceof Error?shown(e):'Categories unavailable.'},{status:e instanceof CategoryError?e.status:/changed|unchanged/i.test(String(e))?409:400,headers});

export async function GET(){try{const a=await access();const {readCategoryCatalog}=await import('@/lib/projects/store');const {pickerCatalog}=await import('@/lib/projects/category-catalog');const catalog=await readCategoryCatalog();return NextResponse.json({catalog:a.internal?catalog:pickerCatalog(catalog),canAdd:a.canAdd,canManage:a.admin},{headers});}catch(e){return failed(e);}}

export async function PUT(request:Request){try{
 const a=await access();const text=await request.text();if(text.length>8000)throw new CategoryError('Category change is too large.',413);
 const change=JSON.parse(text) as Record<string,unknown>;
 if(!change||typeof change!=='object'||Array.isArray(change))throw new CategoryError('Category change required.',400);
 if(!a.internal)throw new CategoryError('Categories are shared across the company. Choose an existing one, or ask the Local Alike team to add it.',403);
 if(change.action==='add'?!a.canAdd&&!a.admin:!a.admin)throw new CategoryError(change.action==='add'?'Project edit access is required to add a category.':'Only company admins can change category settings.',403);
 const {writeCategoryCatalog}=await import('@/lib/projects/store');
 return NextResponse.json(await writeCategoryCatalog(change,a.user.email,a.admin),{headers});
}catch(e){return failed(e instanceof SyntaxError?new CategoryError('Invalid category change.',400):e);}}
