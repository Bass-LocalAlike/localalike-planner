import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canView } from "@/lib/page-permissions";
import { getPermissions } from "@/lib/access";
import { programs, retail } from "@/lib/website/programs";
import { privateHeaders as headers } from "@/lib/website/requests";
export async function GET() {
  const u = await getChatGPTUser();
  const p = u && (await getPermissions(u.email));
  if (
    !p ||
    !(
      [
        "sales.pipeline",
        "sales.itinerary",
        "operations.bookings",
        "project.operation",
      ] as const
    ).some((k) => canView(p, k))
  )
    return Response.json([], { status: 403, headers });
  return Response.json((await programs()).map(retail), { headers });
}
