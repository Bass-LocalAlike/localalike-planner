import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions, getRole, directProjects,ownedProjects} from "@/lib/access";
import { projectGrant, projectNames } from "@/lib/projects/function-access-store";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const role = await getRole(user.email);
  if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
  const permissions=await getPermissions(user.email);
  if(!permissions)return NextResponse.json({error:"Access unavailable"},{status:403,headers:{"Cache-Control":"no-store"}});
  const owned=await ownedProjects(user.email);
  const direct=await directProjects(user.email);
  // Each project grant's own access, so the project workspace can show what the person may do there.
  const editorAccess=Object.fromEntries(await Promise.all(direct.map(async id=>{const g=await projectGrant(user.email,id);return [id,g?{levels:g.levels,authority:g.authority,preset:g.preset,expiresAt:g.expiresAt}:null];})));
  const editorProjects=[...new Set([...direct,...owned])];
  return NextResponse.json({ user, role, permissions, ownedProjects:owned, editorProjects, editorAccess, editorProjectNames:editorProjects.length?await projectNames(editorProjects):{} }, { headers: { "Cache-Control": "no-store" } });
}
