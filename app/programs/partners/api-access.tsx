import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin } from "@/lib/access";
import { officeBookings } from "@/lib/partner-api/bookings";
import { officeTrips } from "@/lib/partner-api/catalog";
import { PartnerError } from "@/lib/partner-api/model";
import { accountById, addPartner, approveContract, cutoffDays, endContract, listPartners, LOG_DAYS, makeToken, openTokens, recentRequests, revokeToken, setCutoffDays, setStatus, setTrip } from "@/lib/partner-api/store";
import { PARTNERS_ORIGIN } from "@/lib/website/hosts";
import { ActionForm, Popup, type ActionResult } from "./api-forms";
import "./api-access.css";

// Partners who connect their own system: who they are, what they may sell and what they did.

async function admin() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/partners?view=api");
  if (!(await isAdmin(user.email))) notFound();
  return user.email;
}
async function act(_: ActionResult, form: FormData): Promise<ActionResult> {
  "use server";
  const actor = await admin(), get = (name: string) => { const value = form.get(name); return typeof value === "string" ? value : ""; }, id = get("id");
  let result: ActionResult = { done: Date.now() };
  try {
    switch (get("do")) {
      case "add": await addPartner(actor, { email: get("email"), business: get("business"), contact: get("contact"), phone: get("phone") }); break;
      case "approve": await approveContract(actor, id, { org: get("org"), credit: get("credit") }); break;
      case "end": await endContract(actor, id); break;
      case "suspend": await setStatus(actor, id, "suspended"); break;
      case "open": await setStatus(actor, id, "active"); break;
      case "revoke": await revokeToken(actor, id, get("token")); break;
      case "trip": await setTrip(actor, get("slug"), get("on") === "yes"); break;
      case "cutoff": await setCutoffDays(actor, get("days")); break;
      case "token": {
        const account = await accountById(id);
        if (!account) return { error: "This partner was not found." };
        const token = await makeToken(actor, account, { name: get("name"), mode: get("mode"), book: get("scope") === "book", days: get("days"), form: get("form") });
        result = token ? { ...result, token } : { error: "This token was already made. Close this and open it again to make another." };
        break;
      }
      default: return { error: "Unknown action." };
    }
  } catch (error) {
    if (error instanceof PartnerError) return { error: error.message };
    throw error;
  }
  revalidatePath("/programs/partners");
  return result;
}

const baht = (satang: number) => "฿" + (satang / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const when = (at: number | string) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const day = (at: number | string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const TABS = [["", "Partners"], ["trips", "Trips"], ["bookings", "Bookings"], ["requests", "Requests"]] as const;
const STATUS: Record<string, string> = { ON_HOLD: "On hold", PENDING: "Waiting for payment", CONFIRMED: "Confirmed", EXPIRED: "Expired", CANCELLED: "Cancelled" };

export async function ApiAccess({ tab = "", partner = "", errors = "", resellers }: { tab?: string; partner?: string; errors?: string; resellers: { email: string; name: string }[] }) {
  await admin();
  return <div className="api-access">
    <nav aria-label="API access" className="api-tabs">{TABS.map(([key, label]) => <Link key={label} prefetch={false} scroll={false} aria-current={key === tab ? "page" : undefined} href={"/programs/partners?view=api" + (key ? "&tab=" + key : "")}>{label}</Link>)}</nav>
    {tab === "trips" ? <Trips/> : tab === "bookings" ? <Bookings partner={partner}/> : tab === "requests" ? <Requests partner={partner} errors={!!errors}/> : <Partners resellers={resellers}/>}
  </div>;
}

async function Partners({ resellers }: { resellers: { email: string; name: string }[] }) {
  const [partners, tokens] = await Promise.all([listPartners(), openTokens()]);
  return <>
    <div className="api-head"><p>Partners register and read the guide at <a href={PARTNERS_ORIGIN}>{PARTNERS_ORIGIN.replace("https://", "")}</a>.</p>
      <Popup label="Add partner" title="Add partner"><ActionForm action={act} submit="Add"><input type="hidden" name="do" value="add"/>
        <label>Business name<input name="business" required maxLength={120}/></label><label>Contact name<input name="contact" required maxLength={120}/></label>
        <label>Google email they sign in with<input name="email" type="email" required maxLength={160}/></label><label>Phone (optional)<input name="phone" type="tel" maxLength={30}/></label></ActionForm></Popup></div>
    {!partners.length && <p>No partners yet.</p>}
    {partners.map((p) => { const own = tokens.filter((t) => t.account === p.id); return <article key={p.id} className="api-row">
      <div><strong>{p.business}</strong><small>{p.contact} · {p.email}{p.phone && " · " + p.phone}</small></div>
      <div>{p.kind === "contract" ? "Contract, pay later" : "Pays through Local Alike"}<small>{p.status === "suspended" ? <b className="api-warn">Suspended</b> : p.contract === "requested" ? <b className="api-warn">Asked for a contract</b> : p.kind === "contract" ? (p.credit === null ? "No ceiling" : "Ceiling " + baht(p.credit)) : "Active"}</small></div>
      <div>{baht(p.owed)} owed<small><Link prefetch={false} href={`/programs/partners?view=api&tab=bookings&partner=${p.id}`}>{p.bookings} booking{p.bookings === 1 ? "" : "s"}</Link></small></div>
      <Popup label="Manage" title={p.business} outline>
        <section><h3>Tokens</h3>
          {!own.length && <p>No open tokens.</p>}
          {own.map((t) => <div key={t.id} className="api-token"><span>{t.name}<small>{t.mode === "live" ? "Live" : "Test"} · {t.scopes === "read" ? "Read only" : "Read and book"} · ends {t.last} · {t.allow ? "from " + t.allow.split("\n").join(", ") : "from anywhere"} · until {day(t.expires)} · {t.used ? "used " + when(t.used) : "never used"}</small></span>
            <ActionForm action={act} submit="Revoke" outline confirm="Revoke this token? Systems using it stop working at once."><input type="hidden" name="do" value="revoke"/><input type="hidden" name="id" value={p.id}/><input type="hidden" name="token" value={t.id}/></ActionForm></div>)}
          {p.status === "active" && <details><summary>Make a token</summary><ActionForm action={act} submit="Make token" oneTime><input type="hidden" name="do" value="token"/><input type="hidden" name="id" value={p.id}/>
            <label>Name<input name="name" required maxLength={60}/></label><label>For<select name="mode"><option value="test">Testing</option><option value="live">Live bookings</option></select></label>
            <label>It can<select name="scope"><option value="book">Read and book</option><option value="read">Read only</option></select></label><label>Works for<select name="days"><option value="365">365 days</option><option value="90">90 days</option></select></label></ActionForm></details>}</section>
        <section><h3>Contract</h3>
          <ActionForm action={act} submit={p.kind === "contract" ? "Save contract" : "Approve contract"}><input type="hidden" name="do" value="approve"/><input type="hidden" name="id" value={p.id}/>
            <label>Reseller agreement its prices come from<select name="org" required defaultValue={p.org}><option value="">Choose</option>{resellers.map((r) => <option key={r.email} value={r.email}>{r.name}</option>)}</select></label>
            <label>Most it may owe, in baht (empty: no ceiling)<input name="credit" type="number" min={1} step="0.01" defaultValue={p.credit === null ? "" : p.credit / 100}/></label></ActionForm>
          {(p.kind === "contract" || p.contract === "requested") && <ActionForm action={act} outline submit={p.kind === "contract" ? "End contract" : "Decline request"} confirm={p.kind === "contract" ? "End this contract? New bookings must be paid first. Bookings already made stay." : "Decline this request?"}><input type="hidden" name="do" value="end"/><input type="hidden" name="id" value={p.id}/></ActionForm>}</section>
        <section><h3>Access</h3><ActionForm action={act} outline submit={p.status === "active" ? "Suspend partner" : "Open again"} confirm={p.status === "active" ? "Suspend this partner? All its tokens stop working at once." : undefined}><input type="hidden" name="do" value={p.status === "active" ? "suspend" : "open"}/><input type="hidden" name="id" value={p.id}/></ActionForm></section>
      </Popup></article>; })}
  </>;
}

async function Trips() {
  const [trips, days] = await Promise.all([officeTrips(), cutoffDays()]);
  return <>
    <ActionForm action={act} submit="Save" inline><input type="hidden" name="do" value="cutoff"/><label>Contract bookings can be cancelled until this many days before travel<input name="days" type="number" min={1} max={90} required defaultValue={days}/></label></ActionForm>
    <p>{trips.filter((t) => t.on).length} of {trips.length} trips are on sale through the API. The limits in Program access still apply.</p>
    {trips.map((trip) => <article key={trip.slug} className="api-row api-trip"><div><strong>{trip.title}</strong><small>{trip.slug}{trip.problem && <> · <b className="api-warn">{trip.problem}</b></>}</small></div>
      <ActionForm action={act} submit={trip.on ? "Take off" : "Put on sale"} outline={trip.on} disabled={!trip.on && !!trip.problem}><input type="hidden" name="do" value="trip"/><input type="hidden" name="slug" value={trip.slug}/><input type="hidden" name="on" value={trip.on ? "no" : "yes"}/></ActionForm></article>)}
  </>;
}

async function Bookings({ partner }: { partner: string }) {
  const rows = await officeBookings(partner);
  return <>
    <p>{partner && rows[0] ? <>{rows[0].business} · <Link prefetch={false} href="/programs/partners?view=api&tab=bookings">Show all partners</Link></> : rows.length === 200 ? "The latest 200 bookings." : `${rows.length} booking${rows.length === 1 ? "" : "s"}.`} Open a live booking by its number to change it.</p>
    {rows.map((b) => <article key={b.order_id} className="api-row"><div><strong>{b.title}</strong><small>{b.option_label} · travels {day(b.day)} · {b.quantity} booked</small></div>
      <div>{b.business}<small>{b.mode === "live" ? <Link prefetch={false} href={"/bookings?order=" + encodeURIComponent(b.order_id)}>{b.order_id}</Link> : b.order_id}{b.reference && " · their " + b.reference}</small></div>
      <div>{STATUS[b.status]}<small>{b.cancelRequested ? <b className="api-warn">Asked to cancel</b> : when(b.created)}</small></div>
      <div>{baht(b.amount)}<small>{b.kind === "contract" ? baht(b.owed) + " owed" : "Traveller pays"}</small></div></article>)}
  </>;
}

async function Requests({ partner, errors }: { partner: string; errors: boolean }) {
  const rows = await recentRequests({ account: partner, errors }), base = "/programs/partners?view=api&tab=requests";
  return <>
    <div className="api-head"><p>The latest 100, kept for {LOG_DAYS} days. Traveller details are never recorded here.</p><nav aria-label="Requests" className="api-tabs"><Link prefetch={false} scroll={false} aria-current={errors ? undefined : "page"} href={base}>All</Link><Link prefetch={false} scroll={false} aria-current={errors ? "page" : undefined} href={base + "&errors=1"}>Errors</Link></nav></div>
    {!rows.length && <p>Nothing yet.</p>}
    {rows.map((r, i) => <article key={r.at + "-" + i} className="api-row"><div><strong>{r.action}</strong><small>{when(r.at)}</small></div><div>{r.business || "Unknown"}<small>{r.mode === "live" ? "Live" : "Test"}</small></div><div>{r.status}<small>{r.error ? <b className="api-warn">{r.error}</b> : "OK"}</small></div><div>{r.ms} ms</div></article>)}
  </>;
}