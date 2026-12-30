import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { ContentError } from "@/lib/website/model";
import { editableSet, resetSet, saveSet, setsToCopy } from "@/lib/website/trip-questions-store";

// What each trip asks its travellers. The same people who look after trips edit it: website editors and Sales.
const headers = { "Cache-Control": "no-store" };
async function access(edit: boolean) {
  const user = await getChatGPTUser();
  if (!user) throw new ContentError("Sign in required.", 401);
  const [website, sales] = await Promise.all([pageAccess(user.email, "marketing.website"), pageAccess(user.email, "sales.pipeline")]);
  if (!(website.view || sales.view)) throw new ContentError("Trip access required.", 403);
  const canEdit = website.edit || sales.edit;
  if (edit && !canEdit) throw new ContentError("You can view these questions but not change them.", 403);
  return { user, canEdit };
}
function failure(error: unknown) {
  const known = error instanceof ContentError;
  return NextResponse.json({ error: known ? error.message : error instanceof SyntaxError ? "Invalid request." : "Questions are unavailable. Try again." }, { status: known ? error.status : error instanceof SyntaxError ? 400 : 503, headers });
}
export async function GET(request: Request) {
  try {
    const { canEdit } = await access(false), [set, copies] = await Promise.all([editableSet(new URL(request.url).searchParams.get("slug")), setsToCopy()]);
    return NextResponse.json({ set, copies: copies.filter((item) => item.slug !== set.slug), canEdit }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const { user } = await access(true);
    if (request.headers.get("origin") !== new URL(request.url).origin) throw new ContentError("Open the questions from Planner.", 403);
    if (!request.headers.get("content-type")?.includes("application/json")) throw new ContentError("JSON required.", 415);
    const text = await request.text();
    if (text.length > 200_000) throw new ContentError("These questions are too long to save.", 413);
    const body = JSON.parse(text) as { action?: unknown; slug?: unknown; set?: unknown; revision?: unknown };
    if (body.action === "reset") return NextResponse.json({ set: await resetSet(body.slug, body.revision) }, { headers });
    if (body.action !== "save") throw new ContentError("Unknown action.");
    return NextResponse.json({ set: await saveSet(user.email, body.slug, body.set, body.revision) }, { headers });
  } catch (error) { return failure(error); }
}
