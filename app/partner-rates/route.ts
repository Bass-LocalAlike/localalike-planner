import {
  rules,
  hotelName,
  hotelSales,
  submitHotel,
} from "@/lib/promotions/channels";
import {
  membership,
  agreement,
  partnerDB,
  roles,
  logChange,
  safePromo,
} from "@/lib/promotions/agreements";
import { auth } from "@/lib/auth/google";
import { programs, partner } from "@/lib/website/programs";
import { privateHeaders } from "@/lib/website/requests";
import { isAdmin } from "@/lib/access";
import { notPartner, partnerMessage, renderStore } from "./storefront";
export const dynamic = "force-dynamic";
const html = {
  ...privateHeaders,
  "Content-Type": "text/html;charset=utf-8",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src https://fonts.gstatic.com; img-src 'self' https:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
async function actor() {
  const user = (await auth())?.user as
    | { email?: string; verifiedForExternal?: boolean }
    | undefined;
  return user?.verifiedForExternal === true ? user.email?.toLowerCase() : "";
}
const deny = (status = 403) =>
  new Response(partnerMessage("Access denied", "<p>This account cannot make that change.</p>", [["/partner-rates", "Back to programs"]]), { status, headers: html });
const redirect = (Location: string) =>
  new Response(null, { status: 303, headers: { ...privateHeaders, Location } });
async function catalog(org: string) {
  const [items, access] = await Promise.all([programs(), rules()]);
  return items.filter(
    (p) => !access.has(p.slug) || access.get(p.slug)!.includes(org),
  );
}
export async function GET(req: Request) {
  const email = await actor();
  if (!email) return redirect("/sign-in?callbackUrl=/partner-rates");
  const m = await membership(email);
  if (!m) {
    // An Admin has no contract of their own; partners are managed on the back-office page.
    if (await isAdmin(email)) return redirect("/programs/partners");
    const thai = /^th\b/i.test(req.headers.get("accept-language") || "");
    return new Response(notPartner(email, thai), { status: 403, headers: html });
  }
  const { org, role } = m,
    params = new URL(req.url).searchParams;
  const present = role === "Presenter" || params.get("mode") === "present";
  const [terms, items, name] = await Promise.all([
    agreement(org),
    catalog(org),
    hotelName(org),
  ]);
  const sales =
    !present && params.get("view") === "orders" ? await hotelSales(org) : [];
  const members =
    !present && role === "Owner" && params.get("view") === "studio"
      ? (
          await (await partnerDB())
            .prepare(
              "SELECT email,role FROM partner_members WHERE org=? ORDER BY email",
            )
            .bind(org)
            .all<{ email: string; role: string }>()
        ).results
      : [];
  return new Response(
    await renderStore({
      terms,
      items,
      name,
      role,
      present,
      params,
      sales,
      members,
    }),
    { headers: html },
  );
}
export async function POST(req: Request) {
  const email = await actor();
  if (!email || req.headers.get("origin") !== new URL(req.url).origin)
    return deny();
  const m = await membership(email);
  if (!m || m.role === "Presenter") return deny();
  const { org, role } = m,
    db = await partnerDB(),
    f = await req.formData(),
    v = (s: string) => String(f.get(s) || "").trim(),
    action = v("action");
  const fail = (message: string) =>
    new Response(partnerMessage("Not saved", "<p>" + message + "</p>", [[action === "profile" || action === "team" ? "/partner-rates?view=studio" : action ? "/partner-rates?view=orders" : "/partner-rates", "Go back"]]), { status: 409, headers: html });
  if (action === "profile") {
    if (!["Owner", "Admin"].includes(role)) return deny();
    const fields = ["organization", "contact", "phone", "logo"].map(v),
      logo = v("logo");
    if (
      !fields[0] ||
      fields.some((x, i) => x.length > [160, 120, 48, 1024][i]) ||
      (logo &&
        (!URL.canParse(logo) ||
          new URL(logo).protocol !== "https:" ||
          !/(^|\.)localalike\.com$/.test(new URL(logo).hostname) ||
          new URL(logo).username ||
          new URL(logo).password))
    )
      return fail("Use a business name and a Local Alike HTTPS logo link.");
    const promo = Math.round(Number(v("promo")) * 100);
    if (
      !v("promo") ||
      !Number.isInteger(promo) ||
      promo < 0 ||
      promo >= 10000 ||
      !safePromo({ ...(await agreement(org)), promo }, await catalog(org))
    )
      return fail(
        "Choose a discount that covers the net rate on every program.",
      );
    await db.batch([
      db
        .prepare(
          "INSERT INTO partner_directory(account,organization,contact,phone,logo) VALUES(?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET organization=excluded.organization,contact=excluded.contact,phone=excluded.phone,logo=excluded.logo",
        )
        .bind(org, ...fields),
      db
        .prepare(
          "INSERT INTO partner_terms(org,promo) VALUES(?,?) ON CONFLICT(org) DO UPDATE SET promo=excluded.promo",
        )
        .bind(org, promo),
      logChange(org, email, action, { promo }),
    ]);
  } else if (action === "team") {
    const member = v("member").toLowerCase(),
      right = v("role");
    if (
      role !== "Owner" ||
      !/^\S+@[^@\s]+\.\S+$/.test(member) ||
      member.length > 160 ||
      member === org
    )
      return deny();
    if (right === "Remove")
      await db.batch([
        db
          .prepare("DELETE FROM partner_members WHERE org=? AND email=?")
          .bind(org, member),
        logChange(org, email, action, { member, right }),
      ]);
    else {
      if (!roles.includes(right) || (await partner(member)))
        return fail(
          "Choose a team member without a separate partner agreement.",
        );
      const result = await db
        .prepare(
          "INSERT INTO partner_members VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role WHERE org=excluded.org",
        )
        .bind(member, org, right)
        .run();
      if (!result.meta.changes) return fail("Unable to assign this account.");
      await logChange(org, email, action, { member, right }).run();
    }
  } else if (action === "collect" || action === "transfer") {
    if (action === "transfer" && role === "Sales") return deny();
    const transfer = v("transfer");
    if (action === "transfer" && (!transfer || transfer.length > 100))
      return fail("Enter the payment reference.");
    const result = await db
      .prepare(
        "UPDATE partner_booking SET " +
          (action === "collect" ? "collected=?" : "transfer=?") +
          " WHERE org=? AND id=? AND " +
          (action === "collect"
            ? "collected IS NULL"
            : "collected IS NOT NULL") +
          " AND EXISTS(SELECT 1 FROM hotel_sales h JOIN hotel_availability a ON h.id=a.id WHERE h.id=partner_booking.id AND h.receipt IS NULL)",
      )
      .bind(
        action === "collect" ? new Date().toISOString() : transfer,
        org,
        v("id"),
      )
      .run();
    if (!result.meta.changes)
      return fail("Refresh the booking and check its availability.");
    await logChange(org, email, action, { id: v("id") }).run();
    return redirect("/partner-rates?view=orders&saved=1");
  } else if (!action) {
    if (!(await submitHotel(email, f)))
      return fail(
        "Check the date, group size and unique reference. Refresh the program to see current prices.",
      );
    return redirect("/partner-rates?view=orders&sent=1");
  } else return deny();
  return redirect("/partner-rates?view=studio&saved=1");
}
