"use client";
import {WebsiteSource} from '@/app/website/source';
import { useState, useEffect } from "react";
import { communityPhoto } from "@/lib/website/photo";
import type { Lead } from "@/lib/website/requests";
import { Button } from "@/components/ui/button";
type Library = { name: string; images: string[] };
const path = "/api/website/requests";
export default function WebsiteRequests({ refresh }: { refresh: () => void }) {
  const [data, set] = useState<{
      items: Lead[];
      library: Library[];
      edit: boolean;
    }>(),
    [message, msg] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      const r = await fetch(path, { cache: "no-store" });
      if (r.ok) set(await r.json());
      else if (r.status !== 403) msg("Unable to load requests.");
    } catch {
      msg("Website requests unavailable.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  if (!data) return message ? <p>{message}</p> : null;
  return (
    <details className="panel" style={{ padding: 16 }}>
      <summary style={{ cursor: "pointer" }}>
        Website requests · {data.items.filter((x) => !x.booking).length} new
      </summary>
      <p role="status">{message}</p>
      {data.items.map((l) => (
        <details key={l.id + "-" + l.revision} style={{ padding: 12 }}>
          <summary>
            <WebsiteSource label={l.share?"Website · Proposal shared":"Website · No shared proposal"}/> {l.day} · {l.name} · {l.title} ·{" "}
            {l.confirmed
              ? "Confirmed"
              : l.share
                ? "Shared"
                : l.booking
                  ? "Pipeline"
                  : "New"}
          </summary>
          <p>
            {l.email} · {l.phone} · {l.guests} travellers · {l.kind}{" "}
            {l.kind === "interest" && `· ${l.people} / ${l.minimum} interested`}
          </p>
          <p>{l.note}</p>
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
          {data.edit && (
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
                  if (!r.ok)
                    throw Error(
                      ((await r.json()) as { error?: string }).error ||
                        "Save failed",
                    );
                  await load();
                  if (action === "accept") refresh();
                  msg(
                    action === "publish"
                      ? "Proposal shared in My trips."
                      : "Saved.",
                  );
                } catch {
                  msg(
                    "Unable to save. Check the fields and reload before retrying.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="revision" value={l.revision} />
              {!l.booking && (
                <Button type="submit" value="accept" disabled={busy}>
                  Add to Sales pipeline
                </Button>
              )}
              {!l.confirmed && (
                <>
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
