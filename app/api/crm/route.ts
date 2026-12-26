import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole, pageAccess } from "@/lib/access";
import { normalizeRole } from "@/lib/page-permissions";
import { CrmError } from "@/lib/crm/model";
import { act, counts, customerValueReport, duplicates, listParties, merges, profile, syncWebsite, type Viewer } from "@/lib/crm/store";

// Customer relationships. Reads and links website records; never changes a booking, payment or request.
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });

async function viewer(): Promise<Viewer | null> {
  const user = await getChatGPTUser();
  if (!user) return null;
  const [crm, bookings, finance] = await Promise.all((["sales.crm", "website.bookings", "finance.invoices"] as const).map((k) => pageAccess(user.email, k)));
  if (!crm.view) return null;
  const role = normalizeRole(String((await getRole(user.email)) || ""));
  return { email: user.email, edit: crm.edit, money: bookings.view || finance.view, merge: crm.edit && (role === "admin" || role === "sales_head") };
}

const fail = (error: unknown) => {
  if (error instanceof CrmError) return reply({ error: error.message }, error.status);
  console.error("crm", error);
  return reply({ error: "Something went wrong. Reload and try again." }, 500);
};

export async function GET(req: Request) {
  const who = await viewer();
  if (!who) return reply({ error: "You don't have access to customers." }, 403);
  const url = new URL(req.url);
  try {
    await syncWebsite(url.searchParams.get("sync") === "1");
    const party = url.searchParams.get("party");
    if (party) {
      const data = await profile(party, who);
      return reply({ ...data, merges: who.merge ? await merges([data.party.id]) : [] });
    }
    const view = url.searchParams.get("view");
    if (view === "duplicates") return reply({ ...(await duplicates()), counts: await counts(), access: { edit: who.edit, merge: who.merge } });
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const data = await listParties(view === "organizations" ? "organizations" : "customers", url.searchParams.get("q") || "", page);
    // Repeat customers and lifetime value: money, so only for people who may see booking amounts.
    const value = who.money && view !== "organizations" ? await customerValueReport().catch(() => null) : null;
    return reply({ ...data, counts: await counts(), value, access: { edit: who.edit, merge: who.merge, money: who.money } });
  } catch (error) { return fail(error); }
}

export async function POST(req: Request) {
  const who = await viewer();
  if (!who) return reply({ error: "You don't have access to customers." }, 403);
  if (req.headers.get("origin") !== new URL(req.url).origin) return reply({ error: "Reload the page and try again." }, 403);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try { return reply(await act(String(body.action || ""), body, who)); }
  catch (error) { return fail(error); }
}
