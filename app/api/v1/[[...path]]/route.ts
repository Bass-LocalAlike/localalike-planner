import { handle } from "@/lib/partner-api/http";

// The partner API (partners.localalike.com/api/v1). proxy.ts answers it only on that address and on a local server.
export const dynamic = "force-dynamic";
export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE };