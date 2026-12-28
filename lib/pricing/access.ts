import "server-only";
import { env } from "cloudflare:workers";
import { OWNER_EMAIL, getProjectScope, pageAccess } from "@/lib/access";
import type { PageKey } from "@/lib/page-permissions";
import { expenseAmounts, type ExpenseDetail } from "@/lib/projects/expense-detail";
import type { Actual, Caps, Level, RequestData } from "./model";
import { list } from "./store";

const AREAS = ["products", "costs", "prices", "quotes", "projects", "profit", "approve", "settings"] as const;
/** Each function has its own page key (None / View / Edit). Accounts limited to chosen projects never reach pricing. */
export async function pricingCaps(address: string): Promise<Caps> {
  const email = address.trim().toLowerCase(), owner = email === OWNER_EMAIL, scoped = !owner && (await getProjectScope(email)) !== null;
  const level = async (key: string): Promise<Level> => { if (owner) return "edit"; if (scoped) return "none"; const p = await pageAccess(email, ("pricing." + key) as PageKey); return p.edit ? "edit" : p.view ? "read" : "none"; };
  const got = await Promise.all(AREAS.map(level)); return { ...(Object.fromEntries(AREAS.map((a, i) => [a, got[i]])) as Record<(typeof AREAS)[number], Level>), owner };
}
export const reaches = (c: Caps) => AREAS.some((a) => c[a] !== "none");

/** Actual spending is read from the Project's own expense records. Pricing keeps no second ledger. */
export const costRef = (costing: string, line: string) => `pricing:${costing}:${line}`;
export async function projectActuals(projectId: string, costing: string, email: string): Promise<Actual[] | null> {
  if (!(await pageAccess(email, "finance.expenses")).view) return null; if (!projectId) return [];
  const rows = await env.DB!.prepare("SELECT payload FROM company_records WHERE module='expenses' AND json_extract(payload,'$.fields.project')=? LIMIT 1000").bind(projectId).all<{ payload: string }>(), lead = `pricing:${costing}:`;
  return (rows.results || []).map((r) => JSON.parse(r.payload) as { id: string; title: string; status: string; fields: Record<string, string>; expenseDetail?: ExpenseDetail }).filter((e) => !["Archived", "Cancelled", "Rejected"].includes(e.status)).map((e) => { const d = e.expenseDetail, ref = d?.sourceRef || ""; return { id: e.id, line: ref.startsWith(lead) ? ref.slice(lead.length).split(":")[0] : "", title: e.title, status: e.status, amount: d ? expenseAmounts(d).recognisedCostSatang / 100 : Number(String(e.fields.amount || "0").replace(/,/g, "")) || 0, recognised: d ? d.recognition === "Incurred" : true, approved: ["Approved", "Reimbursed"].includes(e.status) }; });
}
/** Pricing decisions waiting for this person, for My Approvals. */
export async function pricingApprovals(email: string) {
  const can = await pricingCaps(email); if (can.approve !== "edit") return [];
  return (await list(undefined, ["request"])).filter((r) => r.status === "waiting" && (can.owner || (r.createdBy !== email && (!(r.data as RequestData).approver || (r.data as RequestData).approver === email)))).map((r) => ({ id: r.id, title: r.name, due: (r.data as RequestData).due, by: r.createdBy, type: (r.data as RequestData).type }));
}
