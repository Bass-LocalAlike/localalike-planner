import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canManageRoles, getRole, pageAccess } from "@/lib/access";
import { canView } from "@/lib/page-permissions";
import { programs, retail, rated } from "@/lib/website/programs";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { append, history } from "@/lib/promotions/program-store";
import {
  clean,
  conflicts,
  current,
  type EventRow,
  type Product,
} from "@/lib/promotions/program-offer";
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const error = (message: string, status = 400) =>
  reply({ error: message }, status);
async function handle(req?: Request) {
  const user = await getChatGPTUser();
  if (!user) return error("Sign in required.", 401);
  const [role, p] = await Promise.all([
    getRole(user.email),
    pageAccess(user.email, "marketing.promotions"),
  ]);
  const owner = canManageRoles(role),
    approve = owner || (role === "marketing_head" && p.view),
    edit = owner || (p.edit && p.view);
  if (!owner && !p.view) return error("Promotions access required.", 403);
  const net = owner || canView(p.permissions, "finance.budgets");
  const [groups, docs, rows] = await Promise.all([
    programs(true),
    readDocs("trip"),
    history(),
  ]);
  const items: Product[] = groups
    .filter(rated)
    .map((g) => ({
      slug: g.slug,
      contract: true,
      title: g.title,
      policy: g.pricing,
      single: false,
      services: retail(g).group!.variants.map((v, i) => ({
        ...v,
        ...(net ? { net: g.variants[i].prices } : {}),
      })),
    }));
  for (const doc of docs) {
    const t = doc.data as Trip;
    if (
      t.booking !== "online" ||
      !t.slug ||
      items.some((i) => i.slug === t.slug)
    )
      continue;
    const single = !t.perPerson && !t.rates?.length;
    const services = (t.rates?.length ? t.rates : t.options || [])
      .filter((i) => i.price > 0)
      .map((i) => ({
        label: i.label,
        bands: [single ? "1" : "1-20"],
        prices: [i.price],
      }));
    if (services.length)
      items.push({
        slug: t.slug,
        title: t.title,
        policy: t.pricing,
        single,
        services,
      });
  }
  const version = rows[0]?.seq || 0,
    events = current(rows);
  if (!req)
    return reply({
      items,
      version,
      events: events.map((r) => ({ ...r, actor: approve ? r.actor : "" })),
      edit,
      approve,
    });
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Invalid request.", 403);
  const raw = await req.text();
  if (raw.length > 300000) return error("Selection too large.", 413);
  const b = JSON.parse(raw);
  if (!b || b.version !== version)
    return error(
      "Promotions changed. Reopen to review the latest version.",
      409,
    );
  const prior = events.find((r) => r.seq === b.seq);
  const decision = b.action === "approve" || b.action === "decline";
  if (decision ? !approve : !edit) return error("Permission required.", 403);
  if (
    decision
      ? prior?.state !== "pending"
      : !["save", "cancel"].includes(b.action) ||
        ((b.seq || b.action === "cancel") && prior?.state !== "live")
  )
    return error("Refresh the offer list.", 409);
  if (
    !decision &&
    prior &&
    events.some((r) => r.id === prior.id && r.state === "pending")
  )
    return error("Resolve the pending change first.", 409);
  const id = prior?.id || crypto.randomUUID();
  let offer;
  try {
    offer =
      b.action === "cancel" || b.action === "decline"
        ? prior!
        : clean(decision ? prior! : b.offer, items);
  } catch (e) {
    return error(e instanceof Error ? e.message : "Check promotion.");
  }
  const overlap = conflicts(offer, rows, items, id);
  const state =
    b.action === "decline"
      ? "declined"
      : b.action === "cancel"
        ? "cancelled"
        : !decision && overlap.length
          ? "pending"
          : "live";
  const event: EventRow = {
    ...offer,
    id,
    seq: version + 1,
    state,
    actor: user.email,
    at: new Date().toISOString(),
  };
  if (!(await append(event, version)))
    return error(
      "A teammate just saved. Reload before making a decision.",
      409,
    );
  return reply({ state, overlap });
}
export async function GET() {
  return handle();
}
export async function POST(req: Request) {
  return handle(req);
}
