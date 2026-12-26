import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getProjectScope, pageAccess } from "@/lib/access";
import { readDocs } from "@/lib/website/store";
import type { Trip } from "@/lib/website/model";
import { salesDates } from "@/lib/projects/trip-links-store";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, {status:401});
  if (!(await pageAccess(user.email,"marketing.content_studio")).view || (await getProjectScope(user.email)) !== null)
    return new Response(null, {status:403});
  const [dates, docs] = await Promise.all([salesDates(), readDocs()]);
  const titles = new Map(docs.filter(d=>d.kind==="trip").map(d=>[(d.data as Trip).slug,(d.data as Trip).title]));
  return Response.json(dates.map(d=>({...d,title:titles.get(d.slug)||d.slug})), {headers:{"Cache-Control":"private, no-store"}});
}
