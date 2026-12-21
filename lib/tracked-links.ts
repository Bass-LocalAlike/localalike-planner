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

export type TrackedLinkRow = {
  title:string|null; associationTitle:string|null; id:number; slug:string; destinationUrl:string; utmSource:string; utmMedium:string; utmCampaign:string; utmContent:string; utmTerm:string|null;
  associationType:string|null; associationId:string|null; plannerRow:number|null; campaign:string|null; content:string|null; channel:string|null; active:number; createdBy:string; createdAt:string; updatedAt:string;
  totalClicks:number; uniqueClicks:number; lastClicked:string|null;
};

export async function ensureLinkAssociations(){
 await oncePerDatabase(linkDb(),'tracked_link_tables',async()=>{
 await linkDb().prepare("CREATE TABLE IF NOT EXISTS tracked_link_associations (link_id INTEGER PRIMARY KEY REFERENCES tracked_links(id) ON DELETE CASCADE, record_type TEXT NOT NULL CHECK(record_type IN ('content','project')), record_id TEXT NOT NULL)").run();
 await linkDb().prepare("CREATE TABLE IF NOT EXISTS tracked_link_details (link_id INTEGER PRIMARY KEY REFERENCES tracked_links(id) ON DELETE CASCADE, title TEXT NOT NULL, association_kind TEXT, association_title TEXT, creation_key TEXT UNIQUE, request_hash TEXT)").run();
 });
}

export async function listTrackedLinks() {
  await ensureLinkAssociations();
  const result = await linkDb().prepare(`SELECT d.title, d.association_title AS associationTitle, l.id, l.slug, l.destination_url AS destinationUrl, l.utm_source AS utmSource,
    l.utm_medium AS utmMedium, l.utm_campaign AS utmCampaign, l.utm_content AS utmContent, l.utm_term AS utmTerm,
    COALESCE(d.association_kind,a.record_type) AS associationType, a.record_id AS associationId, l.planner_row AS plannerRow, l.campaign, l.content, l.channel, l.active, l.created_by AS createdBy,
    l.created_at AS createdAt, l.updated_at AS updatedAt, COUNT(c.id) AS totalClicks,
    COUNT(DISTINCT c.visitor_hash) AS uniqueClicks, MAX(c.clicked_at) AS lastClicked
    FROM tracked_links l LEFT JOIN tracked_link_details d ON d.link_id=l.id LEFT JOIN tracked_link_associations a ON a.link_id=l.id LEFT JOIN tracked_link_clicks c ON c.link_id = l.id GROUP BY l.id ORDER BY l.created_at DESC`).all<TrackedLinkRow>();
  return result.results ?? [];
}
