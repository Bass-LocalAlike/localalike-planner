import { env } from "cloudflare:workers";
import { LIST_PAGE_SIZE, pageWindow } from "../list-pager";
import { ContentError } from "./model";

// Live chat between a website visitor and staff. The visitor's device cookie names the chat, as it does
// for My trips; staff answer from Planner. Both sides ask for new messages every few seconds.
export const CHAT_TEXT_MAX = 1000;
const THREAD_LIMIT = 100, PER_MINUTE = 10, NEW_PER_TEN_MINUTES = 60;

export type ChatMessage = { id: number; from: "visitor" | "staff"; text: string; at: number; author?: string };
export type ChatSummary = { id: string; name: string; contact: string; lang: string; page: string; status: "open" | "closed"; lastText: string; lastFrom: "visitor" | "staff"; updated: number };
export type ChatFilter = "waiting" | "open" | "closed";

let ready: Promise<unknown> | undefined;
export async function chatTables() {
  const db = env.DB;
  if (!db) throw new ContentError("Storage unavailable", 503);
  ready ??= db.batch([
    "CREATE TABLE IF NOT EXISTS website_chats(id TEXT PRIMARY KEY,profile TEXT UNIQUE NOT NULL,name TEXT NOT NULL,contact TEXT NOT NULL,lang TEXT NOT NULL,page TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',last_text TEXT NOT NULL DEFAULT '',last_from TEXT NOT NULL DEFAULT 'visitor',created INTEGER NOT NULL,updated INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS web_chat_list ON website_chats(status,last_from,updated)",
    "CREATE INDEX IF NOT EXISTS web_chat_created ON website_chats(created)",
    "CREATE TABLE IF NOT EXISTS website_chat_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,chat TEXT NOT NULL,sender TEXT NOT NULL,author TEXT NOT NULL DEFAULT '',text TEXT NOT NULL,nonce TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(chat,nonce))",
    "CREATE INDEX IF NOT EXISTS web_chat_thread ON website_chat_messages(chat,id)",
  ].map((sql) => db.prepare(sql))).catch((error) => { ready = undefined; throw error; });
  await ready;
  return db;
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value : "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);
function message(input: { text?: unknown; nonce?: unknown }) {
  const text = clean(input.text, CHAT_TEXT_MAX + 1), nonce = typeof input.nonce === "string" && /^[\w-]{8,64}$/.test(input.nonce) ? input.nonce : "";
  if (!text || text.length > CHAT_TEXT_MAX) throw new ContentError(`Write a message of up to ${CHAT_TEXT_MAX} characters.`);
  if (!nonce) throw new ContentError("Reload the page and send the message again.");
  return { text, nonce };
}
const after = (value: unknown) => Math.max(0, Math.trunc(Number(value)) || 0);

async function thread(chat: string, since: number, staff: boolean): Promise<ChatMessage[]> {
  const db = await chatTables();
  const rows = (await db.prepare(`SELECT id,sender AS "from",text,created AS at,author FROM website_chat_messages WHERE chat=? AND id>? ORDER BY id DESC LIMIT ?`).bind(chat, since, THREAD_LIMIT).all<ChatMessage & { author: string }>()).results;
  // A visitor sees that the team answered, not which member of staff did.
  return rows.reverse().map(({ id, from, text, at, author }) => ({ id, from, text, at, ...(staff ? { author } : {}) }));
}
/** Same message sent twice (a retry after a lost reply) is stored once. */
async function store(chat: string, from: "visitor" | "staff", author: string, text: string, nonce: string) {
  const db = await chatTables(), now = Date.now();
  await db.batch([
    db.prepare("UPDATE website_chats SET last_text=?,last_from=?,updated=?,status='open' WHERE id=? AND NOT EXISTS(SELECT 1 FROM website_chat_messages WHERE chat=? AND nonce=?)").bind(text.slice(0, 160), from, now, chat, chat, nonce),
    db.prepare("INSERT OR IGNORE INTO website_chat_messages(chat,sender,author,text,nonce,created) VALUES(?,?,?,?,?,?)").bind(chat, from, author, text, nonce, now),
  ]);
}

/* ---------- Visitor ---------- */
export async function visitorChat(profile: string, since: unknown) {
  if (!profile) return { started: false, messages: [] as ChatMessage[] };
  const chat = await (await chatTables()).prepare("SELECT id FROM website_chats WHERE profile=?").bind(profile).first<string>("id");
  return chat ? { started: true, messages: await thread(chat, after(since), false) } : { started: false, messages: [] as ChatMessage[] };
}
export async function visitorSend(profile: string, input: { text?: unknown; nonce?: unknown; name?: unknown; contact?: unknown; lang?: unknown; page?: unknown; after?: unknown }) {
  const { text, nonce } = message(input), db = await chatTables(), now = Date.now();
  const find = () => db.prepare("SELECT id FROM website_chats WHERE profile=?").bind(profile).first<string>("id");
  let chat = await find();
  if (!chat) {
    const name = clean(input.name, 120);
    if (!name) throw new ContentError("Enter your name.");
    await db.prepare("INSERT OR IGNORE INTO website_chats(id,profile,name,contact,lang,page,created,updated) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM website_chats WHERE created>?)<?")
      .bind(crypto.randomUUID().replaceAll("-", ""), profile, name, clean(input.contact, 160), clean(input.lang, 5), clean(input.page, 200), now, now, now - 600_000, NEW_PER_TEN_MINUTES).run();
    chat = await find();
    if (!chat) throw new ContentError("Chat is busy. Try again in a few minutes.", 429);
  }
  const recent = await db.prepare("SELECT count(*) AS total FROM website_chat_messages WHERE chat=? AND sender='visitor' AND created>? AND nonce<>?").bind(chat, now - 60_000, nonce).first<number>("total");
  if ((recent || 0) >= PER_MINUTE) throw new ContentError("Too many messages. Wait a minute, then try again.", 429);
  await store(chat, "visitor", "", text, nonce);
  return { started: true, messages: await thread(chat, after(input.after), false) };
}
/** My trips moved to another device: its chat goes along, unless that device already had one of its own. */
export const moveChat = async (from: string, to: string) => { await (await chatTables()).prepare("UPDATE OR IGNORE website_chats SET profile=? WHERE profile=?").bind(to, from).run(); };

/* ---------- Staff ---------- */
const SUMMARY = "id,name,contact,lang,page,status,last_text AS lastText,last_from AS lastFrom,updated";
const WHERE: Record<ChatFilter, string> = { waiting: "status='open' AND last_from='visitor'", open: "status='open'", closed: "status='closed'" };
export async function waitingChats() {
  return (await (await chatTables()).prepare(`SELECT count(*) AS total FROM website_chats WHERE ${WHERE.waiting}`).first<number>("total")) || 0;
}
/** One page of chats. Those waiting for an answer come first-in, first-out; the others latest first. */
export async function listChats(filter: string | null, page: number) {
  const key: ChatFilter = filter === "open" || filter === "closed" ? filter : "waiting", db = await chatTables();
  const total = (await db.prepare(`SELECT count(*) AS total FROM website_chats WHERE ${WHERE[key]}`).first<number>("total")) || 0, view = pageWindow(total, page);
  const chats = (await db.prepare(`SELECT ${SUMMARY} FROM website_chats WHERE ${WHERE[key]} ORDER BY updated ${key === "waiting" ? "ASC" : "DESC"},id LIMIT ? OFFSET ?`).bind(LIST_PAGE_SIZE, view.start).all<ChatSummary>()).results;
  return { chats, total, page: view.page, waiting: key === "waiting" ? total : await waitingChats() };
}
export async function staffChat(id: unknown, since: unknown) {
  const chat = typeof id === "string" ? await (await chatTables()).prepare(`SELECT ${SUMMARY} FROM website_chats WHERE id=?`).bind(id).first<ChatSummary>() : null;
  if (!chat) throw new ContentError("This chat was not found.", 404);
  return { chat, messages: await thread(chat.id, after(since), true) };
}
export async function staffSend(email: string, input: { id?: unknown; text?: unknown; nonce?: unknown; after?: unknown }) {
  const { text, nonce } = message(input), { chat } = await staffChat(input.id, Number.MAX_SAFE_INTEGER);
  await store(chat.id, "staff", email, text, nonce);
  return staffChat(chat.id, input.after);
}
export async function setChatStatus(id: unknown, status: unknown, since: unknown) {
  if (status !== "open" && status !== "closed") throw new ContentError("Choose open or closed.");
  const { chat } = await staffChat(id, Number.MAX_SAFE_INTEGER);
  await (await chatTables()).prepare("UPDATE website_chats SET status=? WHERE id=?").bind(status, chat.id).run();
  return staffChat(chat.id, since);
}
