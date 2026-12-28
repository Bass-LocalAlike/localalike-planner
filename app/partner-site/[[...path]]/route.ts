import { partnerPage } from "@/lib/partner-api/site";

// The pages of partners.localalike.com. proxy.ts hands its addresses to this route and refuses it on every other one.
export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  return partnerPage(request, "/" + ((await params).path || []).join("/"));
}