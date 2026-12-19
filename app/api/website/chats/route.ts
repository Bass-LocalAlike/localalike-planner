import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { listChats, setChatStatus, staffChat, staffSend } from "@/lib/website/chat";
import { ContentError } from "@/lib/website/model";

const headers = { "Cache-Control": "no-store" };
/** Chats hold customer contact details, so they use the same permission as website bookings. */
async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const page = await pageAccess(user.email, "website.bookings");
  if (!page.view) throw new ContentError("Booking access required.", 403);
  if (edit && !page.edit) throw new ContentError("You can read chats but not answer them.", 403);
  return { user, canEdit: page.edit };
}
function failure(error: unknown) {
  const known = error instanceof ContentError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid chat request." : "Chat storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}
export async function GET(request: Request) {
  try {
    const { canEdit } = await access(false), query = new URL(request.url).searchParams, id = query.get("id");
    if (id) return NextResponse.json(await staffChat(id, query.get("after")), { headers });
    return NextResponse.json({ ...(await listChats(query.get("filter"), Number(query.get("page")) || 0)), canEdit }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const { user } = await access(true);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open chats from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 8000) throw new ContentError("Message is too long.", 413);
    const body = JSON.parse(text) as { action?: string; id?: unknown; text?: unknown; nonce?: unknown; status?: unknown; after?: unknown } | null;
    if (!body || typeof body !== "object") throw new ContentError("Invalid chat request.");
    return NextResponse.json(body.action === "status" ? await setChatStatus(body.id, body.status, body.after) : await staffSend(user.email, body), { headers });
  } catch (error) { return failure(error); }
}
