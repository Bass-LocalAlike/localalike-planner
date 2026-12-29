import { partnerGet, partnerPost } from "@/lib/partner-api/site";

// Sign-in and the forms of the partner site.
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
export const GET = async (request: Request, { params }: Context) => partnerGet(request, (await params).action);
export const POST = async (request: Request, { params }: Context) => partnerPost(request, (await params).action);