"use client";
import { ExternalLink } from "lucide-react";
import ProgramPicker from '@/app/programs/picker';
import {WebsiteSource} from '@/app/website/source';
import { showProjectResult, type ProjectResult } from '@/app/website/project-notice';
import { useState, useEffect, useRef } from "react";
import { ListPager } from "@/components/list-pager";
import { pageWindow } from "@/lib/list-pager";
import { communityPhoto } from "@/lib/website/photo";
import type { Lead } from "@/lib/website/requests";
import { ownerName } from "@/lib/website/journey-model";
import { Button } from "@/components/ui/button";
type Library = { name: string; images: string[] };
const path = "/api/website/requests";
export default function WebsiteRequests({ refresh, expanded=false }: { refresh: () => void; expanded?:boolean }) {
  const [data, set] = useState<{
      items: Lead[]; page:number; total:number; fresh:number;
      library: Library[];
      edit: boolean;
    }>(),
    [message, msg] = useState(""),
    [busy, setBusy] = useState(false);
  const [query,search]=useState("");
  const turn = useRef(0);
  // Only the newest reply is used, and a failed refresh keeps the rows already on screen.
  async function load(page=data?.page||0) {
    const mine = ++turn.current;
    try {
      const r = await fetch(path+"?page="+page, { cache: "no-store" }), next = r.ok ? await r.json() : undefined;
      if (mine !== turn.current) return;
      if (r.ok) {set(next as typeof data);msg("")}
      else {if(r.status===403)set(undefined);msg(r.status===403?"Website request access is restricted.":"Unable to load requests.")}
    } catch {
      if (mine === turn.current) msg("Website requests unavailable.");
    }
  }
  useEffect(() => {
    const update=()=>{if(!document.hidden && !document.querySelector("details[data-request][open]"))void load()};
    document.addEventListener("visibilitychange",update);
    if(!data) void load();
    return ()=>document.removeEventListener("visibilitychange",update);
  }, [data?.page]);
  if (!data) return message ? <p role="alert">{message}</p> : <p role="status">Loading requests…</p>;
  const matches=(l:Lead)=>[l.name,l.email,l.title,l.day,l.phone].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  return (
    <details open={expanded} className="panel web-inbox" style={{ padding: 16 }}>
      <summary style={{ cursor: "pointer" }}>
        Website requests · {data.fresh} new
      </summary>
      <div className="quote-tools">
      <input type="search" aria-label="Search requests on this page" placeholder="Search this page by customer, trip or date" value={query} onChange={e=>search(e.target.value)}/>
      <Button size="sm" variant="outline" disabled={busy} onClick={()=>{msg("");void load()}}>Refresh requests</Button></div>
      {!!data.items.length&&!data.items.some(matches)&&<p className="sales-empty">No matches on this page. <Button variant="ghost" onClick={()=>search("")}>Clear search</Button></p>}
      {!data.items.length && <p>No website requests yet.</p>}
      <p role="status">{message}</p>
      {data.items.map((l) => (
        <details data-request hidden={!matches(l)} key={l.id + "-" + l.revision} style={{ padding: 12 }}>
          <summary>
            <WebsiteSource label={l.share?"Website · Proposal shared":"Website · No shared proposal"}/><span className="quote-person"><strong>{l.name}</strong><small>{l.title}</small></span><time>{/^\d{4}-\d{2}-\d{2}$/.test(l.day)?new Date(l.day+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):l.day}</time><span className="sales-state">
            {l.kind.startsWith("cancelled-")
              ? "Cancelled by customer"
              : l.confirmed
              ? "Confirmed"
              : l.share
                ? "Shared"
                : l.booking
                  ? "Taken"
                  : "New"}</span>
          </summary>
          <p>
            {l.email} · {l.phone} · {l.guests} travellers · {l.kind.replace("cancelled-", "")==="individual"?"Standard · Check availability":l.kind.replace("cancelled-", "")}{" "}
            {l.kind === "interest" && `· ${l.people} / ${l.minimum} interested`}
          </p>
          <p>{l.note}</p>
          {l.booking && <span className="la-web-source">Taken by {ownerName(l.booking)}</span>}
          {l.order_id && <a className="la-web-source" href={"/bookings?order="+encodeURIComponent(l.order_id)}>Check order</a>}
          {l.share && (
            <p>
              <a href={"/proposal/" + l.share} target="_blank" rel="noreferrer">
                Preview
              </a>{" "}
              ·{" "}
              <a
                target="_blank"
                rel="noreferrer"
                href={"https://go.localalike.com/itinerary-" + l.share}
              >
                Public link
              </a>
            </p>
          )}
          {data.edit && !l.kind.startsWith("cancelled-") && (
            <form
              style={{ display: "grid", gap: 10, maxWidth: 680 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const form = new FormData(e.currentTarget),
                  action =
                    (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                      "value",
                    ) || "draft";
                form.set("action", action);
                setBusy(true);
                msg("");
                try {
                  const r = await fetch(path, { method: "POST", body: form });
                  const saved = (await r.json().catch(() => ({}))) as { error?: string; project?: ProjectResult };
                  if (!r.ok) throw Error(saved.error || "Save failed");
                  if (action === "accept") showProjectResult(saved.project);
                  await load();
                  refresh();
                  msg(
                    action === "publish"
                      ? "Proposal shared in My trips."
                      : "Saved.",
                  );
                } catch (err) {
                  msg(
                    err instanceof Error ? err.message : "Unable to save. Reload before retrying.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="revision" value={l.revision} />
              {!l.booking && (
                <Button type="submit" formNoValidate value="accept" disabled={busy}>
                  Take it
                </Button>
              )}
              {!l.confirmed && (
                <>
                  <ProgramPicker guests={l.guests} day={l.day}/>
                  <input
                    aria-label="Proposal title"
                    name="title"
                    defaultValue={l.title}
                  />
                  <textarea
                    name="body"
                    rows={7}
                    aria-label="Itinerary"
                    placeholder="Day 1 · Arrival, community activities, inclusions and terms"
                    defaultValue={l.body}
                  />
                  <label>
                    Quote total · THB{" "}
                    <input
                      type="number"
                      name="amount"
                      min="0"
                      step=".01"
                      defaultValue={l.amount / 100}
                    />
                  </label>
                  <Photos
                    library={data.library}
                    initial={JSON.parse(l.images)}
                  />
                  <label>
                    Optional custom PDF · up to 1.5 MB{" "}
                    <input name="pdf" type="file" accept="application/pdf" />
                  </label>
                  {!!l.has_pdf && (
                    <label>
                      <input type="checkbox" name="remove" /> Remove uploaded
                      PDF
                    </label>
                  )}
                  <div>
                    <Button
                      type="submit"
                      disabled={busy}
                      value="draft"
                      variant="outline"
                    >
                      {l.share ? "Unshare and save draft" : "Save draft"}
                    </Button>{" "}
                    <Button type="submit" disabled={busy} value="publish">
                      Publish to customer
                    </Button>
                  </div>
                </>
              )}
            </form>
          )}
        </details>
      ))}
      <ListPager pager={{ ...pageWindow(data.total, data.page), total: data.total, setPage: (page) => { if (!busy) void load(page); } }} label="requests"/>
    </details>
  );
}
function Photos({
  library,
  initial,
}: {
  library: Library[];
  initial: string[];
}) {
  const [photos, set] = useState<string[]>(initial);
  return (
    <>
      <select
        aria-label="Add community photos"
        value=""
        onChange={(e) => {
          if (e.target.value)
            set(
              Array.from(
                new Set([
                  ...photos,
                  ...library[Number(e.target.value)].images.slice(0, 4),
                ]),
              ).slice(0, 16),
            );
        }}
      >
        <option value="">Add community photos</option>
        {library.map((t, i) => (
          <option key={i} value={i}>
            {t.name}
          </option>
        ))}
      </select>
      <div>
        {photos.map((url, i) => (
          <button
            type="button"
            key={i}
            aria-label="Remove photo"
            onClick={() => set(photos.filter((_, j) => j !== i))}
          >
            <input type="hidden" name="image" value={url} />
            <img src={communityPhoto(url)} width="90" alt="" />×
          </button>
        ))}
      </div>
      <input
        type="url"
        name="image"
        placeholder="Add another photo · https://"
      />
    </>
  );
}
