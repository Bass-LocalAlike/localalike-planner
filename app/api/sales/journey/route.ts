import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { requests, privateHeaders } from "@/lib/website/requests";
import { readJourney } from "@/lib/website/journey";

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
  const { journey, asked } = await readJourney();
  const revisions = Object.fromEntries(asked.map((r) => [r.id, r.revision]));
  return reply({ ...journey, revisions, edit: user.edit });
}

/** Preserves stored group quotes and publishes the fallback price per person to everyone interested in a join-tour date once its minimum is reached. */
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
    db.prepare(`UPDATE website_requests SET title=?3,body=?4,amount=coalesce((SELECT q.amount FROM website_group_quotes q WHERE q.request_id=website_requests.id),?5*guests),share=CASE WHEN share='' THEN lower(hex(randomblob(16))) ELSE share END,revision=revision+1 WHERE ${waiting}`).bind(slug, day, title, note, price),
    // Publishing starts the 90 days each customer's link works for, as publishing one proposal does.
    db.prepare(`INSERT INTO website_proposal_links(share,published) SELECT share,?3 FROM website_requests WHERE ${waiting} AND share<>'' ON CONFLICT(share) DO UPDATE SET published=excluded.published`).bind(slug, day, at),
  ]);
  return reply({ ok: true, published: updated.meta.changes });
}
