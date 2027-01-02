import { env } from "cloudflare:workers";
import { oncePerDatabase } from "./once-per-database";

export const trackingBaseUrl = () => (process.env.TRACKING_BASE_URL || "https://go.localalike.com").replace(/\/$/, "");

export function normalizeSlug(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export function destinationWithUtm(link: Record<string, unknown>) {
  const url = new URL(String(link.destinationUrl));
  const fields: Array<[string, unknown]> = [["utm_source", link.utmSource], ["utm_medium", link.utmMedium], ["utm_campaign", link.utmCampaign], ["utm_content", link.utmContent], ["utm_term", link.utmTerm]];
  for (const [key, value] of fields) if (value) url.searchParams.set(key, String(value));
  return url.toString();
}

export function linkDb() {
  if (!env.DB) throw new Error("Link tracking database is unavailable");
  return env.DB;
}

export async function ensureLinkAssociations(){
 await oncePerDatabase(linkDb(),'tracked_link_tables',async()=>{
 await linkDb().prepare("CREATE TABLE IF NOT EXISTS tracked_link_associations (link_id INTEGER PRIMARY KEY REFERENCES tracked_links(id) ON DELETE CASCADE, record_type TEXT NOT NULL CHECK(record_type IN ('content','project')), record_id TEXT NOT NULL)").run();
 await linkDb().prepare("CREATE TABLE IF NOT EXISTS tracked_link_details (link_id INTEGER PRIMARY KEY REFERENCES tracked_links(id) ON DELETE CASCADE, title TEXT NOT NULL, association_kind TEXT, association_title TEXT, creation_key TEXT UNIQUE, request_hash TEXT)").run();
 });
}

