import {shown} from '@/lib/shown-error';
import {editorLinks} from '@/lib/projects/editor-links';
import {NextResponse} from 'next/server';
import {projectTeamAccess,TeamError} from '@/lib/studio/project-team-access';
import {projectLinkOptions} from '@/lib/projects/link-options';
export async function GET(request:Request){try{const access=await projectTeamAccess(request);return NextResponse.json(access.direct?await editorLinks(access.user.email,access.id):await projectLinkOptions(request,access.user.email),{headers:{'Cache-Control':'private, no-store'}});}catch(e){return NextResponse.json({error:e instanceof Error?shown(e):'Linked records unavailable.'},{status:e instanceof TeamError?e.status:503,headers:{'Cache-Control':'private, no-store'}});}}
