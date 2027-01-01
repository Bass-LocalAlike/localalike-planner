
import {
  setRule,
} from "@/lib/promotions/channels";
import { listAffiliates } from "@/lib/promotions/affiliates";
import { programs } from "@/lib/website/programs";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin } from "@/lib/access";
import {oncePerDatabase} from "@/lib/once-per-database";
import { env } from "cloudflare:workers";
import { dateTH } from "@/lib/website/programs";
import { redirect, notFound } from "next/navigation";


/** Admins only: everyone else is sent to sign in or told the page is not there. */
export async function access() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/partners");
  if (!(await isAdmin(user.email))) notFound();
  return { owner: true, email: user.email };
}
async function directory(){
  const db=env.DB!;
  await oncePerDatabase(db,"partner_directory_v1",()=>db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS partner_directory(account TEXT PRIMARY KEY,organization TEXT,contact TEXT,phone TEXT,logo TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS reseller_names(email TEXT PRIMARY KEY,name TEXT NOT NULL)")
  ]));
  return db;
}
export async function catalog() {
  await access();
  const db=await directory();
  const [sheets, docs, people, creators, profiles] = await Promise.all([
    programs(true),
    readDocs("trip"),
    env
      .DB!.prepare("SELECT t.email,t.audience,n.name FROM tour_partners t LEFT JOIN reseller_names n ON n.email=t.email WHERE expires>=?")
      .bind(dateTH())
      .all<{ email: string; audience:string; name:string|null }>(),
    listAffiliates(),
    db.prepare("SELECT account,organization,contact,phone,logo FROM partner_directory").all<{account:string;organization:string;contact:string;phone:string;logo:string}>(),
  ]);
  const byId=new Map(profiles.results.map(p=>[p.account,p]));
  return {
    items: [
      ...sheets,
      ...docs.filter((d) => d.kind === "trip").map((d) => d.data as Trip),
    ].sort((a, b) => a.title.localeCompare(b.title)),
    people: [
      ...people.results.map((p) => ({
        id: p.email,
        label:p.audience, email:p.email, organization:p.name||"",contact:"",phone:"",logo:"",
        ...byId.get(p.email),
      })),
      ...creators
        .filter((c) => c.status === "approved")
        .map((c) => ({ id: "aff:" + c.code, label:"Affiliate",email:c.email,organization:"",contact:c.name,phone:c.phone,logo:"",...byId.get("aff:"+c.code) })),
    ],
  };
}
export async function update(f: FormData) {
  "use server";
  await access();
  const { items, people } = await catalog(),
    slug = String(f.get("slug")),
    ids = f.getAll("person").map(String);
  if (
    !items.some((i) => i.slug === slug) ||
    ids.some((id) => !people.some((p) => p.id === id))
  )
    throw Error("Refresh partner access");
  await setRule(slug, f.has("all") ? null : ids);
  if(f.has("inline")) return;
  redirect("/programs/partners?view=access&saved=" + encodeURIComponent(slug));
}

export async function saveProfile(account:string,fields:string[]){
  "use server";
  await access();
  if(!Array.isArray(fields)||fields.length!==4||fields.some((v,i)=>typeof v!=="string"||v.length>[160,120,48,1024][i]))throw Error("Invalid profile");
  const [organization,contact,phone,logo]=fields.map(v=>v.trim());
  if(logo){
    const url=new URL(logo);
    if(url.protocol!=="https:"||url.username||url.password||!/(^|\.)localalike\.com$/.test(url.hostname))throw Error("Invalid logo");
  }
  if(!(await catalog()).people.some(p=>p.id===account))throw Error("Inactive account");
  await (await directory()).prepare("INSERT INTO partner_directory(account,organization,contact,phone,logo) VALUES(?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET organization=excluded.organization,contact=excluded.contact,phone=excluded.phone,logo=excluded.logo").bind(account,organization,contact,phone,logo).run();
}
