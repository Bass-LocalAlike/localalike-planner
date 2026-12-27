"use client";
import { useState, useEffect } from "react";
import type { catalogue, saveProgramme } from "./program-partners";
import { Button } from "@/components/ui/button";
export type Actions = {
  catalogue: typeof catalogue;
  saveProgramme: typeof saveProgramme;
};
type Items = Awaited<ReturnType<typeof catalogue>>;
const cash = (n: number) =>
  "฿" + (n / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
function Row({
  item,
  saveProgramme,
}: { item: Items[number] } & Pick<Actions, "saveProgramme">) {
  const [g, set] = useState(item.grid),
    [on, toggle] = useState(g.rows[0].on),
    [k, choose] = useState(0),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  const row = g.rows[0],
    b = g.bands[k],
    rate = row.rates[k];
  const initial = row.rates.map((x) =>
    x.override === null ? "" : String(x.override / 100),
  );
  const [prices, edit] = useState(initial);
  const dirty = row.on !== on || prices.some((x, i) => x !== initial[i]);
  const client = b ? Math.round((b.retail * (10000 - row.promo)) / 10000) : 0;
  const net = prices[k] ? Math.round(Number(prices[k]) * 100) : rate?.inherited;
  async function submit() {
    if (
      prices.some(
        (x, i) =>
          x !== initial[i] &&
          x !== "" &&
          (!/^\d+(\.\d{1,2})?$/.test(x) ||
            Number(x) <= 0 ||
            Math.round(Number(x) * 100) >
              Math.round((g.bands[i].retail * (10000 - row.promo)) / 10000)),
      )
    ) {
      say(
        "Check net prices. Enter a positive amount up to the client price, with up to two decimals.",
      );
      return;
    }
    wait(true);
    try {
      const result = await saveProgramme(
        g,
        on,
        prices.map((x) => (x === "" ? null : Math.round(Number(x) * 100))),
      );
      if (result.grid) {
        set(result.grid);
        edit(
          result.grid.rows[0].rates.map((x) =>
            x.override === null ? "" : String(x.override / 100),
          ),
        );
        say("Saved");
      } else say(result.error || "Could not save");
    } catch {
      say("Save unconfirmed. Reload to check.");
    } finally {
      wait(false);
    }
  }
  return (
    <tr onChange={() => say("")}>
      <th scope="row">
        <a
          href={
            "/programs?at=" + encodeURIComponent(g.slug) + "&panel=Partners"
          }
        >
          {item.title}
        </a>
        {!item.published && <small>Draft</small>}
        <button
          type="button"
          role="switch"
          aria-label={"Allow partner sales for " + item.title}
          aria-checked={on}
          disabled={busy}
          onClick={() => {
            toggle(!on);
            say("");
          }}
        >
          Allow sales · {on ? "On" : "Off"}
        </button>
        {g.all && !on && (
          <small>Future partners will need approval for this program.</small>
        )}
      </th>
      <td>
        {b ? (
          <>
            <label>
              Service
              <select
                disabled={busy}
                value={b.service}
                onChange={(e) =>
                  choose(g.bands.findIndex((x) => x.service === e.target.value))
                }
              >
                {Array.from(new Set(g.bands.map((x) => x.service))).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Guests
              <select
                disabled={busy}
                value={k}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {g.bands.map(
                  (x, i) =>
                    x.service === b.service && (
                      <option key={i} value={i}>
                        {x.band}
                      </option>
                    ),
                )}
              </select>
            </label>
          </>
        ) : (
          "No rates yet"
        )}
      </td>
      <td>
        {b && (
          <>
            <label>
              Partner net ฿
              <input
                disabled={busy}
                inputMode="decimal"
                placeholder={String(rate.inherited / 100)}
                value={prices[k]}
                onChange={(e) =>
                  edit(prices.map((x, i) => (i === k ? e.target.value : x)))
                }
              />
            </label>
            <small>Default {cash(rate.inherited)}</small>
          </>
        )}
      </td>
      <td>
        {b && (
          <>
            Public {cash(b.retail)}
            <br />
            Client {cash(client)}
            <br />
            Profit {Number.isFinite(net) ? cash(client - net) : "—"}
          </>
        )}
      </td>
      <td>
        <Button type="button" disabled={busy || !dirty} onClick={submit}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {dirty && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              edit(initial);
              toggle(row.on);
              say("");
            }}
          >
            Reset
          </Button>
        )}
        <small role="status">{msg}</small>
      </td>
    </tr>
  );
}
export function ProgrammeList({
  email,
  catalogue,
  saveProgramme,
}: Actions & { email: string }) {
  const [items, set] = useState<Items>(),
    [query, search] = useState(""),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    catalogue(email)
      .then((x) => {
        if (live) set(x);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [email, catalogue]);
  if (!items)
    return (
      <p role="status" className="w-full">
        {failed
          ? "Could not load programs. Reload to retry."
          : "Loading programs…"}
      </p>
    );
  const promo = items[0]?.grid.rows[0].promo || 0;
  const matches = (x: Items[number]) =>
    (x.title + " " + x.grid.slug)
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  return (
    <section className="reseller-programs">
      <h3>
        Program sales · {items.filter(matches).length} of {items.length}
      </h3>
      <p>
        Partner discount {promo / 100}% across all programs. Estimates per
        person before special offers. Clear a net price to restore its default.
      </p>
      <input
        type="search"
        aria-label="Find program"
        placeholder="Find program"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div>
        <table>
          <thead>
            <tr>
              {[
                "Program",
                "Service & guests",
                "Net per person",
                "Estimate",
                "Changes",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          {items.map((x) => (
            <tbody key={x.grid.slug} hidden={!matches(x)}>
              <Row item={x} saveProgramme={saveProgramme} />
            </tbody>
          ))}
        </table>
        {!items.some(matches) && <p>No matching programs</p>}
      </div>
    </section>
  );
}
