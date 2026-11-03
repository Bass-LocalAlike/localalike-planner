import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["admin", "editor", "viewer"] }).notNull(),
  permissionsJson: text("permissions_json"),
  addedBy: text("added_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const metaSettings = sqliteTable("meta_settings", {
  key: text("key").primaryKey(),
  encryptedValue: text("encrypted_value").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const metaConnections = sqliteTable("meta_connections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  connectedBy: text("connected_by").notNull(),
  encryptedToken: text("encrypted_token").notNull(),
  tokenType: text("token_type").notNull(),
  expiresAt: text("expires_at"),
  assetsJson: text("assets_json").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const trackedLinks = sqliteTable("tracked_links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  destinationUrl: text("destination_url").notNull(),
  utmSource: text("utm_source").notNull(),
  utmMedium: text("utm_medium").notNull(),
  utmCampaign: text("utm_campaign").notNull(),
  utmContent: text("utm_content").notNull(),
  utmTerm: text("utm_term"),
  plannerRow: integer("planner_row"),
  campaign: text("campaign"),
  content: text("content"),
  channel: text("channel"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const trackedLinkClicks = sqliteTable("tracked_link_clicks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  linkId: integer("link_id").notNull().references(() => trackedLinks.id, { onDelete: "cascade" }),
  visitorHash: text("visitor_hash").notNull(),
  referrer: text("referrer"),
  clickedAt: text("clicked_at").notNull(),
}, (table) => [
  index("idx_tracked_link_clicks_link_clicked").on(table.linkId, table.clickedAt),
  index("idx_tracked_link_clicks_link_visitor").on(table.linkId, table.visitorHash),
]);

export const projectShares = sqliteTable("project_shares", {
 token: text("token").primaryKey(),
 projectId: text("project_id").notNull(),
 kind: text("kind").notNull(),
 active: integer("active").notNull().default(1),
 createdBy: text("created_by").notNull(),
 createdAt: text("created_at").notNull(),
 updatedAt: text("updated_at").notNull(),
}, table=>[index("idx_project_shares_project").on(table.projectId)]);

export const ugcRecordLinks=sqliteTable('ugc_record_links',{
 id:text('id').primaryKey(),
 collaborationId:text('collaboration_id').notNull(),
 source:text('source').notNull(),
 recordId:text('record_id').notNull(),
 createdBy:text('created_by').notNull(),
 createdAt:text('created_at').notNull(),
});

export const ugcDeliverableDrafts=sqliteTable('ugc_deliverable_drafts',{
 collaborationId:text('collaboration_id').primaryKey(),
 itemsJson:text('items_json').notNull(),
 updatedBy:text('updated_by').notNull(),
 updatedAt:text('updated_at').notNull(),
});

export const ideaBoards=sqliteTable('idea_boards',{
 id:text('id').primaryKey(),name:text('name').notNull(),description:text('description').notNull(),owner:text('owner').notNull(),groupsJson:text('groups_json').notNull(),version:integer('version').notNull().default(1),createdAt:text('created_at').notNull(),
});
export const ideaPositions=sqliteTable('idea_positions',{
 id:text('id').primaryKey(),boardId:text('board_id').notNull(),ideaId:text('idea_id').notNull(),x:integer('x').notNull(),y:integer('y').notNull(),version:integer('version').notNull().default(1),
});
export const ideaConversions=sqliteTable('idea_conversions',{
 ideaId:text('idea_id').primaryKey(),requestId:text('request_id').notNull(),status:text('status').notNull(),contentId:text('content_id'),
});

export const ideaScenes=sqliteTable('idea_scenes',{boardId:text('board_id').primaryKey(),sceneJson:text('scene_json').notNull(),version:integer('version').notNull().default(1)});

// Operational approval payloads/jobs only. Sales business records remain in the master sheet.
export const salesActionRevisions=sqliteTable('sales_action_revisions',{
 id:text('id').primaryKey(),recommendationId:text('recommendation_id').notNull(),payload:text('payload').notNull(),sourceVersion:text('source_version').notNull(),createdBy:text('created_by').notNull(),createdAt:text('created_at').notNull(),
});
export const salesActionJobs=sqliteTable('sales_action_jobs',{
 id:text('id').primaryKey().references(()=>salesActionRevisions.id),recommendationId:text('recommendation_id').notNull(),status:text('status').notNull(),approvedBy:text('approved_by').notNull(),approvedAt:text('approved_at').notNull(),executeAfter:text('execute_after').notNull(),attempts:integer('attempts').notNull().default(0),leaseUntil:text('lease_until'),error:text('error'),resultId:text('result_id'),
},t=>[uniqueIndex('sales_one_active_job').on(t.recommendationId).where(sql`${t.status} IN ('Approved','Retry','Running')`)]);
