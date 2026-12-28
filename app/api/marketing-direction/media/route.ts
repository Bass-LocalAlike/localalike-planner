import { workspaceActor } from "@/lib/marketing-direction/workspace/signin";
import { addMedia, failure, readMedia } from "@/lib/marketing-direction/workspace/service";
import { WorkspaceError } from "@/lib/marketing-direction/workspace/model";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return await readMedia(await workspaceActor(), new URL(request.url).searchParams, request.headers.get("if-none-match")); } catch (e) { return failure(e); }
}
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new WorkspaceError("Open this action from the Back Office.", 403);
    if (Number(request.headers.get("content-length")) > 26_000_000) throw new WorkspaceError("Files can be up to 20 MB. Link larger videos instead.", 413);
    return await addMedia(await workspaceActor(), await request.formData());
  } catch (e) { return failure(e); }
}
