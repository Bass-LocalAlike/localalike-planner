import { getChatGPTUser } from "@/app/chatgpt-auth";
import { pageAccess } from "@/lib/access";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { salesDates, tripTypes } from "@/lib/projects/trip-links-store";
import Home from "@/app/sales/sales-shell";
import {DepartureWorkspace} from "../workspace";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Departures({searchParams}:{searchParams:Promise<{trip?:string;date?:string}>}) {
  const user = await getChatGPTUser();
  if (!user) redirect("/sign-in?callbackUrl=/programs/departures");
  if (!(await pageAccess(user.email, "sales.pipeline")).view) notFound();
  const [docs, types] = await Promise.all([readDocs(), tripTypes()]);
  const trips = docs.filter(doc => doc.kind === "trip").map(doc => doc.data as Trip)
    .sort((a,b) => Number(types[b.slug] === "join") - Number(types[a.slug] === "join") || a.title.localeCompare(b.title));
  const {trip,date}=await searchParams;
  const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  return <Home initialPage="Join Tour"><DepartureWorkspace account={user.email} today={today} dates={await salesDates()} trips={trips.map(t=>({slug:t.slug,title:t.title,join:types[t.slug]==="join"}))} trip={trip} date={date}/></Home>;
}
