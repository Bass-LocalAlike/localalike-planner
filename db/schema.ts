import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["admin", "editor", "viewer"] }).notNull(),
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
