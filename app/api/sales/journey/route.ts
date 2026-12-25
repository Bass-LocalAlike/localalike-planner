import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { requests, privateHeaders, today } from "@/lib/website/requests";
import { orderTable } from "@/lib/website/orders";
import { tripTypes } from "@/lib/projects/trip-links-store";
import { buildJourney, type JourneyOrder, type JourneyRequest } from "@/lib/website/journey-model";

// Sales' one list of every trip in its flow. Reads only what the website already stores; the one write here is
// publishing a join-tour price to everyone interested in a date, which the per-request proposal editor cannot do.
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });
async function access() {
  const user = await getChatGPTUser();
  if (!user) return;
  const [sales, bookings] = await Promise.all((["sales.pipeline", "website.bookings"] as const).map((k) => pageAccess(user.email, k)));
  if (sales.view && bookings.view) return { email: user.email, edit: sales.edit && bookings.edit };
}

export async function GET() {
  const user = await access();
  if (!user) return reply({}, 403);
  const db = await requests();
  await orderTable();
  const [asked, booked, types] = await Promise.all([
    db.prepare("SELECT id,kind,slug,day,guests,minimum,name,title,amount,share,confirmed,booking,order_id,created,revision FROM website_requests ORDER BY created DESC LIMIT 500").all<JourneyRequest & { revision: number }>(),
    // An unpaid checkout older than a day was abandoned and leaves this list, unless it came from a request the customer
    // confirmed. A cancelled booking that was paid stays until it is refunded.
    db.prepare("SELECT o.id,o.payment,o.handling,o.trip_slug,o.trip_title,o.travel_date,o.quantity,o.amount,o.currency,o.customer_name,o.customer_note,o.created_at,o.paid_at,coalesce(l.booking,r.booking,'') AS owner FROM website_orders o LEFT JOIN website_order_links l ON l.order_id=o.id LEFT JOIN website_requests r ON r.order_id=o.id WHERE (o.handling='cancelled' AND o.payment IN ('paid','review')) OR (o.handling<>'cancelled' AND (o.payment IN ('paid','review') OR (o.payment='pending' AND o.created_at>?) OR (o.payment IN ('failed','expired') AND r.id IS NOT NULL))) ORDER BY o.created_at DESC LIMIT 500")
      .bind(new Date(Date.now() - 86_400_000).toISOString()).all<JourneyOrder>(),
    tripTypes(db).catch(() => ({} as Record<string, string>)),
  ]);
  const journey = buildJourney({ requests: asked.results || [], orders: booked.results || [], types, today: today() });
  const revisions = Object.fromEntries((asked.results || []).map((r) => [r.id, r.revision]));
  return reply({ ...journey, revisions, edit: user.edit });
}

/** Publishes one price per person to everyone interested in a join-tour date once its minimum is reached. */
export async function POST(req: Request) {
  const user = await access();
  if (!user?.edit || req.headers.get("origin") !== new URL(req.url).origin) return reply({}, 403);
  const body = (await req.json().catch(() => ({}))) as { action?: string; slug?: string; day?: string; price?: number; title?: string; note?: string };
  if (body.action !== "publish-group") return reply({}, 400);
  const slug = String(body.slug || ""), day = String(body.day || ""), title = String(body.title || "").trim(), note = String(body.note || "").trim();
  const price = Math.round(Number(body.price) * 100);
  if (!slug || !/^\d{4}-\d\d-\d\d$/.test(day) || !title || title.length > 180 || note.length > 15000 || !Number.isSafeInteger(price) || price < 1000 || price > 100_000_000)
    return reply({ error: "Check the trip, the date and a price of at least 10 THB per person." }, 400);
  const db = await requests();
  const group = await db.prepare("SELECT coalesce(sum(guests),0) AS people, coalesce(max(minimum),1) AS minimum FROM website_requests WHERE kind='interest' AND slug=? AND day=?").bind(slug, day).first<{ people: number; minimum: number }>();
  if (!group || group.people < group.minimum) return reply({ error: "This date has not reached its minimum yet." }, 409);
  const waiting = "kind='interest' AND slug=?1 AND day=?2 AND confirmed=0 AND order_id=''";
  const at = Date.now();
  const [updated] = await db.batch([
    db.prepare(`UPDATE website_requests SET title=?3,body=?4,amount=?5*guests,share=CASE WHEN share='' THEN lower(hex(randomblob(16))) ELSE share END,revision=revision+1 WHERE ${waiting}`).bind(slug, day, title, note, price),
    // Publishing starts the 90 days each customer's link works for, as publishing one proposal does.
    db.prepare(`INSERT INTO website_proposal_links(share,published) SELECT share,?3 FROM website_requests WHERE ${waiting} AND share<>'' ON CONFLICT(share) DO UPDATE SET published=excluded.published`).bind(slug, day, at),
  ]);
  return reply({ ok: true, published: updated.meta.changes });
}
