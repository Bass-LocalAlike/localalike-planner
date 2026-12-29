"use client";
import { askConfirm } from "@/components/ui/ask";
import {DateInput} from '@/components/ui/date-input';
import { useState, useEffect } from "react";
import { Tags, Plus, CalendarDays } from "lucide-react";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import RecordPopup, { RecordPopupHeader } from "@/app/studio/record-popup";
import { Button } from "@/components/ui/button";
import {
  bangkok,
  conflicts,
  withOffers,
  type Board,
  type EventRow,
  type Offer,
  type Product,
} from "@/lib/promotions/program-offer";
import { contractPrice } from "@/lib/website/group-price";
import "./program-offers.css";
const endpoint = "/api/promotions/programs";
const thb = (n: number) =>
  "฿" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
const show = (s: string) => s.replace("T", " ");
function status(r: EventRow) {
  return r.state === "pending"
    ? "Awaiting approval"
    : r.ends < bangkok()
      ? "Ended"
      : r.starts > bangkok()
        ? "Scheduled"
        : "Active";
}
export default function ProgramOffers({ slug }: { slug?: string }) {
  const [board, set] = useState<Board>(),
    [draft, open] = useState<EventRow | null>(),
    [message, msg] = useState(""),
    [q, search] = useState("");
  async function load() {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw Error();
      set(await response.json());
    } catch {
      msg("Could not load promotions. Refresh to try again.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const names = new Map(board?.items.map((i) => [i.slug, i.title]));
  const rows = board?.events
    .slice()
    .sort(
      (a, b) => Number(b.state === "pending") - Number(a.state === "pending"),
    )
    .filter(
      (r) =>
        (!slug || r.targets.includes(slug)) &&
        [r.name, ...r.targets.map((s) => names.get(s))]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
  const legacy = board?.items.filter(
    (i) => !slug && i.policy && i.title.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="po-panel">
      <div className="po-line">
        <Tags size={17} />
        <strong>Special pricing &amp; promotions</strong>
        {board?.edit && (!slug || names.has(slug)) && (
          <Button type="button" size="sm" onClick={() => open(null)}>
            <Plus size={15} />
            New promotion
          </Button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {board && (
        <>
          {!slug && (
            <input
              type="search"
              placeholder="Find a promotion or program"
              aria-label="Find a promotion or program"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {rows?.map((r) => (
            <div key={r.seq} className="po-line po-row">
              <div>
                <b>
                  {r.name} · {r.percent}% off
                </b>
                <p>
                  {status(r)} · {show(r.starts)} – {show(r.ends)} Bangkok
                </p>
                <details>
                  <summary>
                    {r.targets.length} programs · {r.from}+ travellers
                  </summary>
                  {r.targets.map((s) => (
                    <p key={s}>{names.get(s) || s}</p>
                  ))}
                </details>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => open(r)}
              >
                {r.state === "pending"
                  ? "Review"
                  : board.edit
                    ? "Edit"
                    : "View"}
              </Button>
            </div>
          ))}
          {!rows?.length && (
            <p>
              {slug && !names.has(slug)
                ? "No eligible service rates."
                : "No promotions yet for this selection."}
            </p>
          )}
          {!!legacy?.length && (
            <details>
              <summary>Existing group rules · {legacy.length}</summary>
              {legacy.map((i) => (
                <p key={i.slug}>
                  <a
                    href={
                      "/programs?panel=Marketing&" +
                      (i.contract ? "at" : "trip") +
                      "=" +
                      encodeURIComponent(i.slug)
                    }
                  >
                    {i.title}
                  </a>
                </p>
              ))}
            </details>
          )}
          {draft !== undefined && (
            <Editor
              board={board}
              initial={draft}
              slug={slug}
              close={() => open(undefined)}
              saved={async (state) => {
                open(undefined);
                msg(
                  state === "pending"
                    ? "Approval requested. Existing prices remain in effect."
                    : "Promotion updated.",
                );
                await load();
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
function Editor({
  board,
  initial,
  slug,
  close,
  saved,
}: {
  board: Board;
  initial: EventRow | null;
  slug?: string;
  close: () => void;
  saved: (state: string) => Promise<void>;
}) {
  const [o, set] = useState<Offer>(
    initial || {
      name: "",
      targets: slug ? [slug] : [],
      from: 1,
      percent: 5,
      starts: bangkok(),
      ends: "",
      travel: "",
    },
  );
  const [query, search] = useState(""),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [sample, pick] = useState(slug || ""),
    [service, select] = useState(0),
    [count, guests] = useState(o.from);
  const update = (part: Partial<Offer>) => set({ ...o, ...part });
  const selected = new Set(o.targets),
    targets = board.items.filter((i) => selected.has(i.slug)),
    matches = board.items.filter((i) =>
      i.title.toLowerCase().includes(query.toLowerCase()),
    );
  const hits = conflicts(o, board.events, board.items, initial?.id),
    pending = initial?.state === "pending",
    locked = pending || !board.edit;
  const protectedCount = targets.filter(
    (i) => i.policy && i.policy.cap < o.percent,
  ).length;
  const product = targets.find((i) => i.slug === sample) || targets[0];
  async function send(action: string) {
    wait(true);
    error("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: board.version,
          action,
          offer: o,
          seq: initial?.seq,
        }),
      });
      const body = (await res.json()) as { error?: string; state: string };
      if (!res.ok) throw Error(body.error || "Could not save.");
      await saved(body.state);
    } catch (e) {
      error(e instanceof Error ? e.message : "Could not save.");
      wait(false);
    }
  }
  return (
    <RecordPopup className="po-editor" onClose={() => !busy && close()}>
      <RecordPopupHeader>
        <DialogTitle>Special pricing &amp; promotions</DialogTitle>
        <DialogDescription>
          {pending
            ? "Review overlapping offers"
            : "Marketing · Booking window in Bangkok time"}
        </DialogDescription>
      </RecordPopupHeader>
      <div className="po-scroll">
        <fieldset disabled={locked || busy} className="po-form">
          <label className="po-wide">
            Promotion name
            <input
              placeholder="e.g. Weekend escape"
              value={o.name}
              maxLength={90}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label>
            Discount %
            <input
              type="number"
              min=".01"
              step=".01"
              max="99.99"
              value={o.percent || ""}
              onChange={(e) => update({ percent: +e.target.value })}
            />
          </label>
          <label>
            From travellers
            <input
              type="number"
              min="1"
              value={o.from || ""}
              onChange={(e) => {
                update({ from: +e.target.value });
                guests(+e.target.value);
              }}
            />
          </label>
          <label>
            Bookings open
            <DateInput
              type="datetime-local"
              value={o.starts}
              onChange={(e) => update({ starts: e.target.value })}
            />
          </label>
          <label>
            Booking deadline
            <DateInput
              type="datetime-local"
              value={o.ends}
              onChange={(e) => update({ ends: e.target.value })}
            />
          </label>
          <details className="po-wide">
            <summary>
              <CalendarDays size={15} /> {o.travel || "All travel dates"}
            </summary>
            <label>
              Only for this departure
              <DateInput
                type="date"
                value={o.travel}
                onChange={(e) => update({ travel: e.target.value })}
              />
            </label>
          </details>
        </fieldset>
        <details className="po-box" open={(!slug && !initial) || undefined}>
          <summary>Programs · {selected.size} selected</summary>
          <input
            type="search"
            placeholder="Search programs"
            aria-label="Search programs"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {!locked && (
            <div className="po-line">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  update({
                    targets: [
                      ...new Set([...o.targets, ...matches.map((i) => i.slug)]),
                    ],
                  })
                }
              >
                Select {query ? "matches" : "all"} ({matches.length})
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => update({ targets: [] })}
              >
                Clear
              </Button>
            </div>
          )}
          {targets.some((t) => t.single) && o.from > 1 && (
            <p role="alert">
              Per-booking programs require a minimum of 1.{" "}
              <button
                type="button"
                onClick={() =>
                  update({
                    targets: targets
                      .filter((t) => !t.single)
                      .map((t) => t.slug),
                  })
                }
              >
                Exclude per-booking programs
              </button>
            </p>
          )}
          <div className="po-list">
            {matches
              .filter((i) => !locked || selected.has(i.slug))
              .map((i) => (
                <label key={i.slug}>
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={selected.has(i.slug)}
                    onChange={(e) =>
                      update({
                        targets: e.target.checked
                          ? [...o.targets, i.slug]
                          : o.targets.filter((s) => s !== i.slug),
                      })
                    }
                  />
                  {i.title}
                </label>
              ))}
          </div>
        </details>
        {product && (
          <div className="po-box">
            <div className="po-line">
              <b>Price preview</b>
              <small>Saved rates · {o.percent}% off</small>
            </div>
            <select
              aria-label="Preview program"
              value={product.slug}
              onChange={(e) => {
                pick(e.target.value);
                select(0);
              }}
            >
              {targets.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.title}
                </option>
              ))}
            </select>
            <div className="po-pair">
              <label>
                Service or rate
                <select
                  value={product.services[service] ? service : 0}
                  onChange={(e) => select(+e.target.value)}
                >
                  {product.services.map((s, i) => (
                    <option key={i} value={i}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Travellers
                <input
                  type="number"
                  min="1"
                  value={count || ""}
                  disabled={product.single}
                  onChange={(e) => guests(+e.target.value)}
                />
              </label>
            </div>
            {product.single && <small>Flat price per booking</small>}
            <Preview
              product={product}
              service={service}
              count={product.single ? 1 : count}
              offer={o}
            />
          </div>
        )}
        {!!hits.length && (
          <div className="po-notice">
            <b>Approval required</b>
            <p>{hits.join(" · ")}</p>
            {board.events
              .filter((r) => hits.includes(r.name) && r.id !== initial?.id)
              .map((r) => (
                <p key={r.seq}>
                  {r.percent}% off · {r.from}+ · {show(r.starts)} –{" "}
                  {show(r.ends)}
                </p>
              ))}
            One offer applies during the overlap. Pricing owners or Marketing
            heads choose which offer applies.
          </div>
        )}
        {!!protectedCount && (
          <div className="po-notice">
            Discount exceeds the limit for {protectedCount} programs. Customers
            will need a quote.
          </div>
        )}
        {pending && (
          <p>
            Requested by {initial.actor || "Marketing"} · {o.targets.length}{" "}
            programs
          </p>
        )}
      </div>
      <div className="po-footer">
        {err && <p role="alert">{err}</p>}
        {initial && !locked && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (await askConfirm("End this promotion for all its programs?", "End promotion", true)) void send("cancel");
            }}
          >
            End promotion
          </Button>
        )}
        {pending && board.approve ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => send("decline")}
            >
              Keep existing
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => send("approve")}
            >
              Approve new offer
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={close}
              disabled={busy}
            >
              Close
            </Button>
            {!locked && (
              <Button
                type="button"
                disabled={
                  busy ||
                  !o.targets.length ||
                  !o.name.trim() ||
                  !o.ends ||
                  !o.starts
                }
                onClick={async () => {
                  if (
                    o.targets.length === 1 ||
                    (await askConfirm(
                      "Save this promotion for " +
                        o.targets.length +
                        " programs?",
                      "Save promotion",
                    ))
                  )
                    void send("save");
                }}
              >
                {hits.length ? "Request approval" : "Save promotion"}
              </Button>
            )}
          </>
        )}
      </div>
    </RecordPopup>
  );
}
function Preview({
  product,
  service,
  count,
  offer,
}: {
  product: Product;
  service: number;
  count: number;
  offer: Offer;
}) {
  const s = product.services[service] || product.services[0];
  try {
    const quote = contractPrice(
      s,
      count,
      offer.travel,
      withOffers(product.policy, [offer]),
    );
    if (!quote) return <p>No rate for this group size.</p>;
    const total = quote.amount / 100,
      net = s.net?.[quote.index],
      profit = net === undefined ? undefined : total - net * count;
    return (
      <div className="po-totals" aria-live="polite">
        <div>
          Retail<b>{thb(s.prices[quote.index] * count)}</b>
        </div>
        <div>
          Final price<b>{thb(total)}</b>
        </div>
        <div>
          Gross profit<b>{profit === undefined ? "—" : thb(profit)}</b>
        </div>
        {count < offer.from && <small>Below minimum group size</small>}
      </div>
    );
  } catch {
    return <p>Quote required. Check the discount cap or minimum price.</p>;
  }
}
