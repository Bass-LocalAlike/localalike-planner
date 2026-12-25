import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { privateHeaders } from "@/lib/website/requests";
import { deliveryTrips } from "@/lib/website/delivery";
import type { PageKey } from "@/lib/page-permissions";

// Paid trips for Operations, Project portfolio and Project reports. Read-only: work on a trip happens in its
// booking (Sales) and its Project (tasks, suppliers, costs).
const VIEWS: Record<string, PageKey> = { operation: "project.operation", projects: "project.performance", reports: "project.reports" };

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401, headers: privateHeaders });
  const key = VIEWS[new URL(request.url).searchParams.get("view") || "operation"];
  if (!key || !(await pageAccess(user.email, key)).view) return Response.json({ error: "This page is not available for your account." }, { status: 403, headers: privateHeaders });
  try { return Response.json(await deliveryTrips(), { headers: privateHeaders }); }
  catch { return Response.json({ error: "Trips could not be loaded. Try again." }, { status: 503, headers: privateHeaders }); }
}
