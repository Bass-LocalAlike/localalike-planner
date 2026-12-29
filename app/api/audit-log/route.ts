import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin } from "@/lib/access";
import { CATEGORIES } from "@/lib/audit/routes";
import { choices, list, PAGE_SIZE } from "@/lib/audit/store";

const headers = { "Cache-Control": "private, no-store" };
const refused = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

/** The audit log, for site Admins only. Reading is all there is: this address cannot change or delete an entry. */
export async function GET(request: Request) {
  try {
    const user = await getChatGPTUser();
    if (!user) return refused("Sign in required.", 401);
    if (!(await isAdmin(user.email))) return refused("Only an Admin can open the audit log.", 403);
    if (!env.DB) return refused("The audit log is unavailable.", 503);
    const query = new URL(request.url).searchParams, value = (name: string) => (query.get(name) ?? "").slice(0, 200), category = value("category");
    const filters = { person: value("person"), department: value("department"), category: Object.hasOwn(CATEGORIES, category) ? category : "", from: value("from"), to: value("to"), q: value("q"), page: Number(value("page")) || 0 };
    const [found, options] = await Promise.all([list(env.DB, filters), choices(env.DB)]);
    return NextResponse.json({ ...found, size: PAGE_SIZE, ...options }, { headers });
  } catch (error) {
    console.error("audit-log-read-failed", error instanceof Error ? error.message.slice(0, 200) : "unknown");
    return refused("The audit log could not be read. Try again.", 503);
  }
}
