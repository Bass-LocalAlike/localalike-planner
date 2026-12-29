// The workspace API without the sign-in step, so the tests and the local preview run exactly what production runs.
import { env } from "cloudflare:workers";
import { TYPES, LIMITS, uploadSignature } from "../../platform/upload-policy";
import { type Kind, type Media, KINDS, WorkspaceError, isId } from "./model";
import { type Actor, anyAccess, can, rightAt } from "./permissions";
import * as store from "./store";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
export function failure(e: unknown) {
  if (e instanceof WorkspaceError) return json({ error: e.message, detail: e.detail }, e.status);
  console.error("marketing workspace failed", e instanceof Error ? e.message : "unknown");
  return json({ error: "Marketing Direction is unavailable right now. Your unsaved work is kept in this browser." }, 502);
}
const yearOf = (v: string | null) => { const y = Number(v); if (!Number.isInteger(y) || y < 2000 || y > 2099) throw new WorkspaceError("Choose a year."); return y; };
const kindOf = (v: string | null) => { if (!KINDS.includes(v as Kind)) throw new WorkspaceError("Unknown record."); return v as Kind; };
const idOf = (v: string | null) => { if (!isId(v)) throw new WorkspaceError("Unknown record."); return v; };
const must = (a: Actor) => { if (!anyAccess(a)) throw new WorkspaceError("The annual workspace has not been shared with your account.", 403); };

export async function read(a: Actor, p: URLSearchParams): Promise<Response> {
  const view = p.get("view") || "home";
  if (view === "home") {
    const open = anyAccess(a);
    return json({ open, me: { email: a.email, owner: a.owner, manage: can(rightAt(a, {}), "manage"), sensitive: rightAt(a, {}).sensitive, approve: a.owner || a.grants.some((g) => ["approve", "manage"].includes(g.level)) }, years: open ? await store.years(a) : [], legacy: a.owner ? await store.legacyBoards() : [] });
  }
  must(a);
  switch (view) {
    case "year": return json(await store.openYear(a, yearOf(p.get("year"))));
    case "sections": return json(await store.openSections(a, yearOf(p.get("year")), (p.get("ids") || "").split(",").filter(Boolean)));
    case "values": return json({ values: await store.values(a, (p.get("years") || "").split(",").filter(Boolean).map(yearOf)) });
    case "history": return json({ versions: await store.history(a, kindOf(p.get("kind")), idOf(p.get("id"))) });
    case "comments": return json({ comments: await store.comments(a, kindOf(p.get("kind")), idOf(p.get("id"))) });
    case "approvals": return json({ approvals: await store.approvals(a, yearOf(p.get("year"))) });
    case "activity": return json(await store.activity(a, yearOf(p.get("year"))));
    case "search": return json({ results: await store.search(a, p.get("q") || "", p.get("year") ? yearOf(p.get("year")) : null) });
    case "library": return json({ media: await store.library(a) });
    case "templates": return json({ templates: await store.listKind(await store.workspaceDb(), "template", "archived=0 ORDER BY updated_at DESC LIMIT 200") });
    case "access": return json({ grants: await store.access(a) });
    case "knowledge": return json(await store.knowledge(a, yearOf(p.get("year"))));
    case "migration": return json({ years: await store.migrateLegacy(a, false) });
    case "legacy": {
      if (!a.owner) throw new WorkspaceError("Earlier dashboards open for Admins only.", 403);
      const b = await store.legacyBoard(yearOf(p.get("year")), Number(p.get("rev")));
      if (!b) throw new WorkspaceError("This revision does not exist.", 404);
      return json(b);
    }
  }
  throw new WorkspaceError("Unknown request.");
}
export async function write(a: Actor, body: Record<string, unknown> | null): Promise<Response> {
  must(a);
  if (!body || typeof body !== "object") throw new WorkspaceError("Invalid request.");
  switch (body.op) {
    case "save": return json(await store.apply(a, body as never));
    case "draft": return json(await store.saveDraft(a, yearOf(String(body.year)), body.changes));
    case "request": return json(await store.requestApproval(a, body as never));
    case "decide": return json(await store.decide(a, body as never));
    case "activate": return json(await store.activate(a, body as never));
    case "comment": return json({ comments: await store.comment(a, body as never) });
    case "grant": return json({ grants: await store.setGrant(a, body as never) });
    case "year": return json(await store.createYear(a, body as never));
    case "migrate": return json({ years: await store.migrateLegacy(a, body.write === true) });
  }
  throw new WorkspaceError("Unknown request.");
}

// ---------- Files. Originals are kept as uploaded; the browser also sends a screen-size copy and a thumbnail. ----------
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const bucket = () => { const b = env.BUCKET as { put: (k: string, v: Uint8Array, o: object) => Promise<unknown>; get: (k: string) => Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null> } | undefined; if (!b) throw new WorkspaceError("File storage is unavailable.", 503); return b; };
export const FILE_TYPES = [...new Set([...TYPES.request, ...TYPES.studio])];
export async function readMedia(a: Actor, p: URLSearchParams, etag: string | null): Promise<Response> {
  must(a);
  const id = idOf(p.get("id")), size = p.get("size") || "display", m = await store.mediaFor(a, id), tag = `"${id}-${size}"`;
  const safe = m.name.replace(/[^\w .()-]/g, "_").slice(0, 120), name = { "Content-Disposition": `${size === "original" ? "attachment" : "inline"}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(m.name)}` };
  // Access is checked every time; only the bytes are reused from the browser's own copy.
  const h = { "Cache-Control": "private, no-cache", ETag: tag, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", ...name };
  if (etag === tag) return new Response(null, { status: 304, headers: h });
  if (m.store.kind === "link") throw new WorkspaceError("This item is a link, not a file.", 404);
  if (m.store.kind === "legacy") {
    const bytes = await store.legacyBytes(m.store.year, m.store.rev, m.store.page);
    if (!bytes) throw new WorkspaceError("This file is not available.", 404);
    return new Response(bytes, { headers: { ...h, "Content-Type": "image/webp" } });
  }
  const key = size === "thumb" ? m.store.thumb || m.store.display || m.store.key : size === "original" ? m.store.key : m.store.display || m.store.key, o = await bucket().get(key);
  if (!o) throw new WorkspaceError("This file is not available.", 404);
  return new Response(o.body, { headers: { ...h, "Content-Type": key === m.store.key ? m.mime : "image/webp" } });
}
export async function addMedia(a: Actor, form: FormData): Promise<Response> {
  must(a);
  const year = yearOf(String(form.get("year"))), meta = JSON.parse(String(form.get("meta") || "{}")) as Partial<Media>, url = String(form.get("url") || "");
  if (url) return json({ media: await store.addMedia(a, year, { ...meta, name: meta.name || url, mime: "text/uri-list", store: { kind: "link", url } }) });
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw new WorkspaceError("Choose a file.");
  if (file.size > LIMITS.studio) throw new WorkspaceError("Files can be up to 20 MB. Link larger videos instead.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!FILE_TYPES.includes(file.type) || !uploadSignature(bytes, file.type)) throw new WorkspaceError("Use JPEG, PNG, WebP, MP4, WebM, PDF, Word, Excel or PowerPoint files.", 415);
  const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes)), same = await store.mediaByHash(sha256);
  if (same) { try { await store.mediaFor(a, same.id); return json({ media: same, reused: true }); } catch { /* stored elsewhere, but not for this person: keep their own copy */ } }
  if (!a.owner && !a.grants.some((g) => ["edit", "approve", "manage"].includes(g.level) && g.role !== "AI Agent")) throw new WorkspaceError("Adding files needs edit access.", 403);
  const base = `marketing-direction/${year}/${crypto.randomUUID()}`, put = (key: string, v: Uint8Array, type: string) => bucket().put(key, v, { httpMetadata: { contentType: type } });
  await put(base + "/original", bytes, file.type);
  const small: { display?: string; thumb?: string } = {};
  for (const k of ["display", "thumb"] as const) { const f = form.get(k); if (f instanceof File && f.size && f.size < 3e6) { const b = new Uint8Array(await f.arrayBuffer()); if (uploadSignature(b, "image/webp")) { await put(`${base}/${k}.webp`, b, "image/webp"); small[k] = `${base}/${k}.webp`; } } }
  return json({ media: await store.addMedia(a, year, { ...meta, name: meta.name || file.name, mime: file.type, bytes: file.size, sha256, store: { kind: "blob", key: base + "/original", ...small } }) });
}
