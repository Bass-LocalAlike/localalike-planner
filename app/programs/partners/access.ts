
import {
  setRule,
} from "@/lib/promotions/channels";
import { listAffiliates } from "@/lib/promotions/affiliates";
import { programs } from "@/lib/website/programs";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getRole } from "@/lib/access";
import { env } from "cloudflare:workers";
import { dateTH } from "@/lib/website/programs";
import { redirect, notFound } from "next/navigation";


async function access() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/partners");
  if ((await getRole(user.email)) !== "owner") notFound();
  return { owner: true, email: user.email };
}
export async function catalog() {
  const [sheets, docs, people, creators] = await Promise.all([
    programs(true),
    readDocs("trip"),
    env
      .DB!.prepare("SELECT email FROM tour_partners WHERE expires>=?")
      .bind(dateTH())
      .all<{ email: string }>(),
    listAffiliates(),
  ]);
  return {
    items: [
      ...sheets,
      ...docs.filter((d) => d.kind === "trip").map((d) => d.data as Trip),
    ].sort((a, b) => a.title.localeCompare(b.title)),
    people: [
      ...people.results.map((p) => ({
        id: p.email,
        label: "Reseller · " + p.email,
      })),
      ...creators
        .filter((c) => c.status === "approved")
        .map((c) => ({ id: "aff:" + c.code, label: "Affiliate · " + c.name })),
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
