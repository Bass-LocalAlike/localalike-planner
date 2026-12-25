import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { privateHeaders } from "@/lib/website/requests";
import { deliveryPayments } from "@/lib/website/delivery";

// Invoices & Payments: money received through the website and quotes still to be paid. Read-only; payouts to
// the bank are on Bank Transfers.
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401, headers: privateHeaders });
  if (!(await pageAccess(user.email, "finance.invoices")).view) return Response.json({ error: "This page is not available for your account." }, { status: 403, headers: privateHeaders });
  try { return Response.json(await deliveryPayments(), { headers: privateHeaders }); }
  catch { return Response.json({ error: "Payments could not be loaded. Try again." }, { status: 503, headers: privateHeaders }); }
}
