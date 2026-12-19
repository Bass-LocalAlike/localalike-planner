import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { waitingChats } from "@/lib/website/chat";
import { listDocs, readDoc, saveDoc } from "@/lib/website/store";

const headers = { "Cache-Control": "no-store" };
const MAX_BODY = 400_000;

async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const page = await pageAccess(user.email, "marketing.website");
  if (!page.view) throw new ContentError("Website access required.", 403);
  if (edit && !page.edit) throw new ContentError("You can view the website content but not change it.", 403);
  return { user, canEdit: page.edit, canBookings: (await pageAccess(user.email, "website.bookings")).view };
}
function failure(error: unknown) {
  const known = error instanceof ContentError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid website request." : "Website storage is unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}

/** `?id=` returns one whole document; otherwise one page of the list, filtered in the database. */
export async function GET(request: Request) {
  try {
    const { user, canEdit, canBookings } = await access(false), query = request ? new URL(request.url).searchParams : new URLSearchParams(), id = query.get("id");
    if (id) {
      const doc = await readDoc(id);
      if (!doc) throw new ContentError("This item no longer exists. Reload the list.", 404);
      return NextResponse.json({ doc }, { headers });
    }
    const [list, pipeline, chatsWaiting] = await Promise.all([
      listDocs({ kind: query.get("kind") || "", q: query.get("q") || "", source: query.get("source") || "", status: query.get("status") || "", page: Number(query.get("page")) || 0 }),
      pageAccess(user.email, "sales.pipeline"),
      canBookings ? waitingChats().catch(() => 0) : 0,
    ]);
    return NextResponse.json({ ...list, canEdit, canBookings, canRequests: canBookings && pipeline.view, chatsWaiting }, { headers });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const { user } = await access(true);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open the editor from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > MAX_BODY) throw new ContentError("This item is too large to save.", 413);
    return NextResponse.json({ doc: await saveDoc(user.email, JSON.parse(text)) }, { headers });
  } catch (error) { return failure(error); }
}
