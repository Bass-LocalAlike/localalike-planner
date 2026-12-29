"use client";
import { askConfirm } from "@/components/ui/ask";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ListPager } from "@/components/list-pager";
import { useFilteredPage, useServerPage } from "@/components/use-server-page";
import { pageWindow } from "@/lib/list-pager";
import { LANGUAGES } from "@/lib/website/model";
import type { ChatFilter, ChatMessage, ChatSummary } from "@/lib/website/chat";
import "./website.css";

type ListReply = { chats: ChatSummary[]; total: number; waiting: number; canEdit?: boolean };
type ThreadReply = { chat: ChatSummary; messages: ChatMessage[]; error?: string };
const FILTERS: { key: ChatFilter; label: string; none: string }[] = [
  { key: "waiting", label: "Waiting for a reply", none: "No one is waiting for a reply." },
  { key: "open", label: "Open", none: "No open chats." },
  { key: "closed", label: "Closed", none: "No closed chats." },
];
const when = (at: number) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const language = (code: string) => LANGUAGES.find((item) => item.code === code)?.nativeName || code;

/** Calls `run` every `ms` while the tab is visible, and at once when it becomes visible again. */
function useWhileVisible(run: () => void, ms: number) {
  useEffect(() => {
    const tick = () => { if (!document.hidden) run(); }, timer = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [run, ms]);
}

/** Staff inbox for the website's live chat. */
export default function WebsiteChats({ onWaiting }: { onWaiting?: (count: number) => void }) {
  const [filter, setFilter] = useState<ChatFilter>("waiting"), [page, setPage] = useFilteredPage(filter), [id, setId] = useState("");
  const { body, error, loading, reload } = useServerPage<ListReply>(`/api/website/chats?filter=${filter}&page=${page}`, "Chats could not be loaded.");
  useWhileVisible(reload, 15_000);
  const waiting = body?.waiting;
  useEffect(() => { if (waiting !== undefined) onWaiting?.(waiting); }, [waiting, onWaiting]);
  if (id) return <Thread key={id} id={id} canEdit={!!body?.canEdit} onBack={() => { setId(""); reload(); }}/>;
  if (!body) return error ? <div className="wm-empty"><strong>{error}</strong><Button variant="outline" size="sm" onClick={reload}>Try again</Button></div> : <div className="wm-empty" role="status">Loading chats…</div>;
  return <div className="wm-grid single"><aside className="wm-list wm-list-full" aria-label="Website chats">
    <div className="wm-filters">{FILTERS.map((item) => <button key={item.key} className={filter === item.key ? "active" : ""} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}{item.key === "waiting" && !!body.waiting && ` (${body.waiting})`}</button>)}<Button variant="outline" size="sm" onClick={reload} disabled={loading}><RefreshCw/> Reload</Button></div>
    {error && <p className="wm-notice" role="alert">{error}</p>}
    {body.chats.map((chat) => <button key={chat.id} className="wm-row" onClick={() => setId(chat.id)}><strong>{chat.name}</strong><small className="wm-chat-last">{chat.lastFrom === "staff" ? "Team: " : ""}{chat.lastText}</small><small>{when(chat.updated)} · {language(chat.lang)}{chat.status === "open" && chat.lastFrom === "visitor" && <Badge>Waiting</Badge>}</small></button>)}
    {!body.chats.length && <p className="wm-hint">{FILTERS.find((item) => item.key === filter)!.none}</p>}
    <ListPager pager={{ ...pageWindow(body.total, page), total: body.total, setPage }} label="chats" onChange={() => {}}/>
  </aside></div>;
}

function Thread({ id, canEdit, onBack }: { id: string; canEdit: boolean; onBack: () => void }) {
  const [chat, setChat] = useState<ChatSummary | null>(null), [messages, setMessages] = useState<ChatMessage[]>([]), [error, setError] = useState("");
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const last = useRef(0), nonce = useRef(""), log = useRef<HTMLOListElement>(null), alive = useRef(true);
  const accept = useCallback((reply: ThreadReply) => {
    if (!alive.current) return;
    setChat(reply.chat); setError("");
    const fresh = reply.messages.filter((item) => item.id > last.current);
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].id;
    setMessages((old) => [...old, ...fresh]);
  }, []);
  const load = useCallback(() => {
    void fetch(`/api/website/chats?id=${id}&after=${last.current}`, { cache: "no-store" })
      .then(async (response) => { const reply = await response.json() as ThreadReply; if (!response.ok) throw new Error(reply.error); accept(reply); })
      .catch((problem) => { if (alive.current) setError(problem instanceof Error && problem.message ? problem.message : "This chat could not be loaded."); });
  }, [id, accept]);
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [load]);
  useWhileVisible(load, 5_000);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages]);

  async function post(payload: object) {
    setBusy(true);
    try {
      const response = await fetch("/api/website/chats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, after: last.current, ...payload }) }), reply = await response.json() as ThreadReply;
      if (!response.ok) throw new Error(reply.error || "Try again.");
      accept(reply);
      return true;
    } catch (problem) { toast.error("Not sent", { description: problem instanceof Error ? problem.message : "Try again." }); return false; }
    finally { if (alive.current) setBusy(false); }
  }
  async function reply() {
    if (busy || !text.trim()) return;
    nonce.current ||= crypto.randomUUID();
    if (await post({ text, nonce: nonce.current })) { setText(""); nonce.current = ""; }
  }
  return <div className="wm-grid single"><section className="wm-editor">
    <header className="wm-editor-head"><Button variant="outline" size="sm" className="wm-back" onClick={async () => { if (!text.trim() || await askConfirm("Discard the reply you have not sent?", "Discard reply", true)) onBack(); }}><ArrowLeft/> All chats</Button>
      <div><h2>{chat?.name || "Chat"}</h2><small>{chat ? [chat.contact || "No email or phone given", language(chat.lang), `started on ${chat.page || "/"}`].join(" · ") : "Loading…"}</small></div>
      {canEdit && chat && <div className="wm-bar-actions"><Button variant="outline" size="sm" disabled={busy} onClick={() => void post({ action: "status", status: chat.status === "open" ? "closed" : "open" })}>{chat.status === "open" ? "Close chat" : "Reopen chat"}</Button></div>}</header>
    {error && <p className="wm-notice" role="alert">{error}</p>}
    <ol className="wm-chat-log" ref={log} aria-live="polite" aria-label="Messages">{messages.map((item) => <li key={item.id} className={item.from}><p>{item.text}</p><small>{item.from === "staff" ? `${item.author} · ` : ""}{when(item.at)}</small></li>)}</ol>
    {canEdit ? <form className="wm-chat-form" onSubmit={(event) => { event.preventDefault(); void reply(); }}>
      <Textarea aria-label="Reply" placeholder="Write a reply" rows={2} maxLength={1000} value={text} onChange={(event) => { setText(event.target.value); nonce.current = ""; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void reply(); } }}/>
      <Button type="submit" disabled={busy || !text.trim()}><Send/> Send</Button>
    </form> : <p className="wm-hint wm-chat-form">You can read chats but not answer them.</p>}
  </section></div>;
}
