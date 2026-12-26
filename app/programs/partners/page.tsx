import Home from "@/app/sales/sales-shell";
import {getChatGPTUser} from "@/app/chatgpt-auth";
import {getRole} from "@/lib/access";
import {env} from "cloudflare:workers";
import {dateTH} from "@/lib/website/programs";
import {redirect,notFound} from "next/navigation";
import {Button} from "@/components/ui/button";
import AffiliatesPanel from "@/app/promotions/affiliates-panel";
import "@/app/commerce/commerce.css";
import "@/app/promotions/promotions.css";
export const dynamic="force-dynamic";
async function access(){
 const user=await getChatGPTUser();
 if(!user)redirect("/sign-in?callbackUrl=/programs/partners");
 if(await getRole(user.email)!=="owner")notFound();
 return {owner:true};
}
async function manage(f: FormData) {
  "use server";
  const a = await access();
  if (!a.owner) notFound();
  const email = String(f.get("email")).toLowerCase().trim(),
    type = String(f.get("type")),
    expires = String(f.get("expires"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error("Invalid email");
  if (type === "Remove")
    await env
      .DB!.prepare("DELETE FROM tour_partners WHERE email=?")
      .bind(email)
      .run();
  else if (
    ["Hotel", "Partner"].includes(type) &&
    /^\d{4}-\d\d-\d\d$/.test(expires) &&
    expires >= dateTH() &&
    expires <= "2027-10-31"
  )
    await env
      .DB!.prepare("INSERT OR REPLACE INTO tour_partners VALUES (?,?,?)")
      .bind(email, type, expires)
      .run();
  else throw Error("Check expiry");
  redirect("/programs/partners");
}
export default async function Partners({searchParams}:{searchParams:Promise<{view?:string}>}){
 const a=await access();
 const affiliates=(await searchParams).view==="affiliates";
  const grants = a.owner
    ? (
        await env
          .DB!.prepare(
            "SELECT email,audience,expires FROM tour_partners ORDER BY email",
          )
          .all<{ email: string; audience: string; expires: string }>()
      ).results
    : [];
return <Home initialPage="Tour Programs"><section className="mx-auto max-w-6xl space-y-5 p-4">
<a href="/programs">← Programs</a><h1 className="text-2xl font-semibold">Partners</h1>
<nav className="flex flex-wrap gap-2">{["Resellers","Affiliates"].map((label,i)=><a key={label} className={"rounded-lg px-4 py-2 "+(affiliates===!!i?"bg-blue-600 text-white":"bg-muted")} href={i?"/programs/partners?view=affiliates":"/programs/partners"}>{label}</a>)}</nav>
{affiliates?<div className="cm pr"><a href="https://www2.localalike.com/my-trips?view=affiliate">Creator dashboard ↗</a><AffiliatesPanel/></div>:<>
      {a.owner && (
        <details open id="partners" className="rounded-xl border p-4">
          <summary className="cursor-pointer">
            Reseller access · {grants.length}
          </summary>
          <p className="my-3">
            Hotels and travel partners sign in with an approved Google account to see net prices.
          </p>
          <input
            aria-label="Share link"
            readOnly
            className="w-full bg-transparent"
            value="https://office.localalike.com/partner-rates"
          />
          {grants.map((g) => (
            <form
              className="flex flex-wrap items-center gap-2"
              action={manage}
              key={g.email}
            >
              <input type="hidden" name="email" value={g.email} />
              {g.email} · {g.audience} · {g.expires}
              <Button variant="outline" name="type" value="Remove">
                Revoke
              </Button>
            </form>
          ))}
          <form action={manage} className="mt-3 flex flex-wrap gap-3">
            <input
              className="rounded border bg-transparent p-2"
              type="email"
              name="email"
              required
              placeholder="Partner email"
            />
            <select name="type" aria-label="Account type">
              <option>Hotel</option>
              <option>Partner</option>
            </select>
            <input
              type="date"
              aria-label="Access until"
              name="expires"
              min={dateTH()}
              max="2027-10-31"
              required
            />
            <Button>Grant access</Button>
          </form>
        </details>
      )}
</>}
</section></Home>}