import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getPermissions, getRole, directProjects,ownedProjects} from "@/lib/access";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const role = await getRole(user.email);
  if (!role) return NextResponse.json({ error: "Access not assigned" }, { status: 403 });
  const permissions=await getPermissions(user.email);
  if(!permissions)return NextResponse.json({error:"Access unavailable"},{status:403,headers:{"Cache-Control":"no-store"}});
  return NextResponse.json({ user, role, permissions, editorProjects:[...await directProjects(user.email),...await ownedProjects(user.email)] }, { headers: { "Cache-Control": "no-store" } });
}
