import { workspaceActor } from "@/lib/marketing-direction/workspace/signin";
import { failure, read, write } from "@/lib/marketing-direction/workspace/service";
import { WorkspaceError } from "@/lib/marketing-direction/workspace/model";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return await read(await workspaceActor(), new URL(request.url).searchParams); } catch (e) { return failure(e); }
}
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) throw new WorkspaceError("Open this action from the Back Office.", 403);
    if (Number(request.headers.get("content-length")) > 6_000_000) throw new WorkspaceError("This save is too large. Save fewer changes at a time.", 413);
    return await write(await workspaceActor(), await request.json().catch(() => null) as Record<string, unknown> | null);
  } catch (e) { return failure(e); }
}
