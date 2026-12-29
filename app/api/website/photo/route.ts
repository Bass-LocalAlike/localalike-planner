import {env} from "cloudflare:workers";
import {getChatGPTUser} from "@/app/chatgpt-auth";
import {pageAccess} from "@/lib/access";
import type {Post} from "@/lib/website/model";

export async function GET(request:Request) {
  const key = new URL(request.url).searchParams.get("id") || "";
  const missing = () => new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
  if (!/^[a-f0-9]{64}$/.test(key) || !env.DB) return missing();
  const path = "https://office.localalike.com/api/website/photo?id="+key;
  // Only a published article referencing this exact image may expose it to guests.
  const matches = await env.DB.prepare(
    "SELECT data_json FROM website_content WHERE kind='post' AND instr(data_json,?)>0"
  ).bind(path).all<{data_json:string}>();
  const visible = matches.results.some(row=>{
    const post=JSON.parse(row.data_json) as Post;
    return post.published === true && (post.image===path ||
      [post.sections,post.thaiCopy?.sections].some(group=>group?.some(section=>
        section.some(b=>b.type==="image" && b.src===path))));
  });
  if(!visible){
    const user=await getChatGPTUser();
    if(!user || !(await pageAccess(user.email,"marketing.website")).view) return missing();
  }
  const row=await env.DB.prepare("SELECT photo FROM journal_photos WHERE id=?").bind(key).first<{photo:ArrayBuffer}>();
  if(!row)return missing();
  return new Response(new Uint8Array(row.photo),{headers:{
    "Content-Type":"image/webp","X-Content-Type-Options":"nosniff","X-Robots-Tag":visible?"index":"noindex",
    "Cache-Control":visible?"public,max-age=300":"private,no-store"
  }});
}
