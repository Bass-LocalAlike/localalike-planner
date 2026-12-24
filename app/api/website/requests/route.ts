import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess, getRole } from "@/lib/access";
import { callMaster } from "@/lib/sales-master/server";
import { callStudio } from "@/lib/studio/server";
import { mayCreateProjects, projectForRequest } from "@/lib/projects/trip-auto";
import { publicSite } from "@/lib/website/store";
import { LIST_PAGE_SIZE, pageWindow } from "@/lib/list-pager";
import {
  Lead,
  isCancelled,
  fields,
  requests,
  privateHeaders,
  key,
  proposalPublished,
} from "@/lib/website/requests";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: privateHeaders });
async function access() {
  const user = await getChatGPTUser();
  if (!user) return;
  const [pipeline, bookings] = await Promise.all(
    (["sales.pipeline", "website.bookings"] as const).map((k) =>
      pageAccess(user.email, k),
    ),
  );
  if (pipeline.view && bookings.view)
    return { email: user.email, edit: pipeline.edit && bookings.edit };
}
export async function GET(req: Request) {
  const user = await access();
  if (!user) return reply({}, 403);
  const db = await requests();
  const counts=await db.prepare("SELECT count(*) total,count(CASE WHEN booking='' AND kind NOT LIKE 'cancelled-%' THEN 1 END) fresh FROM website_requests").first<{total:number,fresh:number}>();
  const view=pageWindow(counts?.total||0,req?Number(new URL(req.url).searchParams.get("page"))||0:0);
  const leads = await db
    .prepare(
      "SELECT " +
        fields.replace("profile,", "") +
        ",CASE WHEN kind='interest' THEN sum(guests) OVER (PARTITION BY slug,day,kind) ELSE guests END AS people FROM website_requests ORDER BY (booking='' AND kind NOT LIKE 'cancelled-%') DESC, created DESC,id DESC LIMIT ? OFFSET ?",
    )
    .bind(LIST_PAGE_SIZE,view.start).all();
  // The photo picker takes four photos at most from each trip; published content is cached.
  const library = (await publicSite()).site.trips.map((t) => ({
    name: t.place || t.title,
    images: t.images.slice(0, 4),
  }));
  return reply({ items: leads.results, page: view.page, total:counts?.total, fresh:counts?.fresh, library, edit: user.edit });
}
export async function POST(req: Request) {
  const user = await access();
  if (!user?.edit || req.headers.get("origin") !== new URL(req.url).origin)
    return reply({}, 403);
  if (Number(req.headers.get("content-length")) > 1800000)
    return reply({ error: "Maximum PDF size is 1.5 MB" }, 413);
  const f = await req.formData(),
    v = (k: string) => String(f.get(k) || "").trim(),
    db = await requests();
  const l = await db
    .prepare(
      "SELECT " + fields + " FROM website_requests WHERE id=? AND revision=?",
    )
    .bind(v("id"), Number(v("revision")))
    .first<Lead>();
  if (!l) return reply({ error: "Reload this request." }, 409);
  if (isCancelled(l)) return reply({ error: "The customer cancelled this request." }, 409);
  if (v("action")==="accept" && l.booking) return reply({ok:true});
  if (!["accept","publish","draft"].includes(v("action"))) return reply({},400);
  if (v("action") === "accept" && !l.booking) {
    const clean = (s: string) => s.replace(/^[=+@-]/, "'$&");
    const result = await callMaster({
      action: "booking.save",
      module: "pipeline",
      actor: user.email,
      role: await getRole(user.email),
      requestId: "website-" + l.id,
      changes: {
        "Project / Inquiry": clean(l.title),
        Client: clean(l.name),
        Status: "Pipeline: New",
        "Travel Start": l.day,
        Notes: [
          "Website " + l.kind + " · " + l.id,
          l.guests + " travellers",
          l.email,
          l.phone,
          ...(l.slug.startsWith("group-")?[l.slug,"Estimate THB "+l.amount/100]:[]),
          l.note,
        ].join(" · "),
      },
    });
    const id = (result.item as { id?: string })?.id;
    if (!id)
      return reply({ error: "Check the pipeline before retrying." }, 409);
    await db
      .prepare(
        "UPDATE website_requests SET booking=?,revision=revision+1 WHERE id=? AND booking=''",
      )
      .bind(id, l.id)
      .run();
    // A private tour request gets its proposal Project (switch on). Never blocks the Sales booking.
    const project = l.kind !== "private" ? null : !(await mayCreateProjects(user.email)) ? { skipped: "Your account cannot create Projects, so none was created." }
      : await projectForRequest({ id: l.id, title: l.title, name: l.name, day: l.day, guests: l.guests }, user.email, (b) => callStudio(b, 1));
    return reply({ ok: true, project });
  }
  if (l.confirmed)
    return reply({ error: "Confirmed proposals are locked." }, 409);
  const amount = Math.round(Number(v("amount")) * 100),
    images = f.getAll("image").map(String).filter(Boolean);
  if (
    images.length > 16 ||
    images.some((x) => x.length > 2048 || !/^https:\/\/[^\s"'<>]+$/.test(x)) ||
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount > 1000000000 ||
    !v("title") ||
    v("title").length > 180 ||
    v("body").length > 15000
  )
    return reply({ error: "Check title, total and secure photo URLs." }, 400);
  const file = f.get("pdf");
  let pdf = null;
  if (file instanceof File && file.size) {
    if (file.size > 1500000 || (await file.slice(0, 5).text()) !== "%PDF-")
      return reply({ error: "Choose a PDF under 1.5 MB." }, 400);
    pdf = await file.arrayBuffer();
  }
  const share = v("action") === "publish" ? l.share || key() : "";
  const result = await db
    .prepare(
      "UPDATE website_requests SET title=?,body=?,images=?,amount=?,share=?,pdf=CASE WHEN ?=1 THEN NULL ELSE coalesce(?,pdf) END,revision=revision+1 WHERE id=? AND revision=? AND confirmed=0",
    )
    .bind(
      v("title"),
      v("body"),
      JSON.stringify(images),
      amount,
      share,
      f.has("remove") ? 1 : 0,
      pdf,
      l.id,
      l.revision,
    )
    .run();
  // Publishing starts the 90 days the link works for; publishing again renews them.
  if (result.meta.changes && share) await proposalPublished(share);
  return result.meta.changes
    ? reply({ ok: true })
    : reply({ error: "Reload before editing." }, 409);
}
