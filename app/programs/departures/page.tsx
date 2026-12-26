import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { tripTypes } from "@/lib/projects/trip-links-store";
import { TripOperations, OtherTrip } from "@/app/website/trip-departures";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Departures() {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/departures");
  if (!(await pageAccess(user.email, "sales.pipeline")).view) notFound();
  const [docs, types] = await Promise.all([readDocs(), tripTypes()]);
  const trips = docs.filter(doc => doc.kind === "trip").map(doc => doc.data as Trip)
    .sort((a,b) => Number(types[b.slug] === "join") - Number(types[a.slug] === "join") || a.title.localeCompare(b.title));
  return <main className="mx-auto max-w-5xl space-y-4 p-5">
    <a className="text-sm underline" href="/programs">← Tour programs</a>
    <h1 className="text-2xl font-semibold">Join tour departures</h1>
    {trips.filter(t => types[t.slug] === "join").map(t => <section className="rounded-xl border p-4" key={t.slug}>
      <h2 className="font-semibold">{t.title}</h2><TripOperations sales slug={t.slug} title={t.title}/>
    </section>)}
    <h2 className="font-semibold">Other trips</h2>
    {trips.filter(t => types[t.slug] !== "join").map(t => <OtherTrip key={t.slug} slug={t.slug} title={t.title}/>)}
  </main>;
}
