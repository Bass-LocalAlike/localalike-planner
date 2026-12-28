"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import "./partner-grid.css";
export type Grid = {
  slug: string;
  revision: number;
  all: boolean;
  bands: { service: string; band: string; base: number; retail: number }[];
  rows: {
    email: string;
    title: string;
    ready: boolean;
    plan: string;
    promo: number;
    on: boolean;
    rates: { inherited: number; override: number | null }[];
  }[];
};
const cash = (n: number) =>
  "฿" + (n / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const draft = (g: Grid) =>
  g.rows.map((r) => ({
    on: r.on,
    prices: r.rates.map((x) =>
      x.override === null ? "" : String(x.override / 100),
    ),
  }));
export function PartnerGrid({
  initial,
  save,
}: {
  initial: Grid;
  save: (
    previous: Grid,
    next: { all: boolean; rows: { on: boolean; prices: (number | null)[] }[] },
  ) => Promise<{ error?: string; grid?: Grid }>;
}) {
  const [g, set] = useState(initial),
    [rows, edit] = useState(() => draft(initial)),
    [all, toggle] = useState(initial.all),
    [k, choose] = useState(0),
    [query, search] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const b = g.bands[k],
    services = Array.from(new Set(g.bands.map((x) => x.service)));
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => {
    say("");
    edit(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  };
  const dirty =
    all !== g.all || JSON.stringify(rows) !== JSON.stringify(draft(g));
  const reset = (data: Grid) => {
    set(data);
    edit(draft(data));
    toggle(data.all);
  };
  const submit = async () => {
    const next = rows.map((r) => ({
      on: r.on,
      prices: r.prices.map((v) =>
        v === "" ? null : Math.round(Number(v) * 100),
      ),
    }));
    for (const [i, row] of next.entries())
      for (const [j, price] of row.prices.entries()) {
        if (price === null || price === g.rows[i].rates[j].override) continue;
        if (
          !Number.isSafeInteger(price) ||
          price <= 0 ||
          price >
            Math.round(
              (g.bands[j].retail * (10000 - g.rows[i].promo)) / 10000,
            ) ||
          price / 100 !== Number(rows[i].prices[j])
        ) {
          search("");
          choose(j);
          say(
            "Check " +
              g.rows[i].email +
              " · Enter a positive net up to the client price, with at most two decimals.",
          );
          return;
        }
      }
    wait(true);
    try {
      const result = await save(g, { all, rows: next });
      if (result.grid) {
        reset(result.grid);
        say("Partner changes saved.");
      } else say(result.error || "Refresh and try again.");
    } catch {
      say("Could not save. Reload to check current prices.");
    } finally {
      wait(false);
    }
  };
  const matches = g.rows
    .map((r, i) => ({ ...r, i }))
    .filter((r) =>
      (r.title + " " + r.email)
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    );
  return (
    <section className="pm-box partner-grid">
      <div className="pg-line">
        <h2>Partner sales</h2>
        <a
          href={
            "/programs/partners?view=rates&program=" +
            encodeURIComponent(g.slug)
          }
        >
          Rate agreements →
        </a>
      </div>
      <fieldset disabled={busy}>
        {b ? (
          <div className="pg-tools">
            <label>
              Service
              <select
                value={b.service}
                onChange={(e) =>
                  choose(g.bands.findIndex((x) => x.service === e.target.value))
                }
              >
                {services.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Guests
              <select value={k} onChange={(e) => choose(+e.target.value)}>
                {g.bands.map((x, j) =>
                  x.service === b.service ? (
                    <option key={j} value={j}>
                      {x.band}
                    </option>
                  ) : null,
                )}
              </select>
            </label>
            <label>
              Find partner
              <input
                type="search"
                value={query}
                placeholder="Name or email"
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
        ) : (
          <p>Set program prices in Pricing to enable partner rates.</p>
        )}
        {b && (
          <p>
            Per person · Public <b>{cash(b.retail)}</b> · Default net{" "}
            <b>{cash(b.base)}</b>
          </p>
        )}
        <table>
          <thead>
            <tr>
              {[
                "Partner",
                "Allow partner sales",
                "Partner net ฿",
                "Partner discount",
                "Client price",
                "Gross profit",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.map(({ i, ...r }) => {
              const row = rows[i],
                rate = r.rates[k],
                v = row.prices[k],
                cost = v ? Math.round(Number(v) * 100) : rate?.inherited,
                client = b
                  ? Math.round((b.retail * (10000 - r.promo)) / 10000)
                  : 0;
              return (
                <tr key={r.email}>
                  <td>
                    <strong>{r.title}</strong>
                    <small>{r.email}</small>
                    <small>
                      {r.plan}
                      {!r.ready && " · Booking name needed"}
                    </small>
                  </td>
                  <td data-label="Allow partner sales">
                    <button
                      type="button"
                      className="pg-switch"
                      role="switch"
                      aria-label={"Allow partner sales for " + r.email}
                      aria-checked={row.on}
                      onClick={() => {
                        if (row.on) toggle(false);
                        update(i, { on: !row.on });
                      }}
                    >
                      {row.on ? "On" : "Off"}
                    </button>
                  </td>
                  <td data-label="Partner net ฿">
                    {b ? (
                      <div>
                        <input
                          aria-label={"Partner net for " + r.email}
                          type="text"
                          inputMode="decimal"
                          placeholder={String(rate.inherited / 100)}
                          value={v}
                          onChange={(e) =>
                            update(i, {
                              prices: row.prices.map((s, j) =>
                                j === k ? e.target.value : s,
                              ),
                            })
                          }
                        />
                        <small>{v ? "Override" : "Inherited"}</small>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td data-label="Partner discount">{r.promo / 100}%</td>
                  <td data-label="Client price">{b ? cash(client) : "—"}</td>
                  <td data-label="Gross profit">
                    {!b
                      ? "—"
                      : cost > 0 && client >= cost
                        ? cash(client - cost)
                        : "Check net"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!matches.length && <p className="list-empty">No matching approved partners.</p>}
        <small>
          Clear a net price to inherit the agreement. Discounts apply across the
          partner’s catalogue. Client prices use base retail before date and
          group offers.
        </small>
        <label className="pg-all">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => {
              toggle(e.target.checked);
              if (e.target.checked) edit(rows.map((r) => ({ ...r, on: true })));
              say("");
            }}
          />
          Allow all current and future approved accounts, including affiliates
        </label>
        {g.all && !all && (
          <small>
            Only selected partners and currently approved affiliates will keep
            access. New accounts will need approval for this program.
          </small>
        )}
        <div className="pg-line">
          <a
            href={
              "/programs/partners?view=access&program=" +
              encodeURIComponent(g.slug)
            }
          >
            Partner details &amp; affiliate access →
          </a>
          <div className="pg-line">
            {dirty && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  reset(g);
                  say("");
                }}
              >
                Discard
              </Button>
            )}
            <Button type="button" disabled={!dirty} onClick={submit}>
              {busy ? "Saving…" : "Save partner changes"}
            </Button>
          </div>
        </div>
        <p role="status">{message}</p>
      </fieldset>
    </section>
  );
}
