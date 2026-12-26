"use client";
import { useState } from "react";
import {
  contractPrice,
  retailRate,
  validatePolicy,
  type Policy,
} from "@/lib/website/group-price";
import type { Variant } from "@/lib/website/programs";
import GroupPricing from "./group-pricing";
const money = (n: number) =>
  "฿" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
export default function RateSheet({
  variants,
  net,
  owner,
  initial,
  start,
  end,
}: {
  variants: Variant[];
  net?: Variant[];
  owner: boolean;
  initial?: Policy;
  start: string;
  end: string;
}) {
  const [choice, select] = useState(0),
    [count, setCount] = useState("1"),
    [date, setDate] = useState(
      () =>
        [start, new Date(Date.now() + 25200000).toISOString().slice(0, 10)]
          .sort()
          .pop()!,
    ),
    [policy, setPolicy] = useState(initial),
    [rates, setRates] = useState(() => net?.map((v) => v.prices.map(String)));
  const invalid =
    rates?.findIndex((row) =>
      row.some((n) => !Number.isInteger(+n) || +n < 1 || +n > 500000),
    ) ?? -1;
  const v = variants[choice];
  if (!v) return <p className="rate-sheet">No service rates available.</p>;
  const prices = rates?.[choice]?.map((n) => retailRate(Number(n))) ?? v.prices;
  const guests = Number(count);
  let quote: ReturnType<typeof contractPrice>,
    reason = "No confirmed rate for this group size.";
  if (!date || date < start || date > end)
    reason = "Choose a date within the contract period.";
  else
    try {
      quote = contractPrice(
        { ...v, prices },
        guests,
        date,
        validatePolicy(policy, 10000),
      );
    } catch {
      reason = "Review pricing rules or request a custom quote.";
    }
  return (
    <section className="rate-sheet space-y-4">
      <div className="rate-preview" onChange={(e) => e.stopPropagation()}>
        <label>
          Service option
          <select
            disabled={invalid >= 0}
            value={choice}
            onChange={(e) => select(Number(e.target.value))}
          >
            {variants.map((x, i) => (
              <option key={i} value={i}>
                {i + 1}. {x.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Travellers
          <input
            form="preview-only"
            type="number"
            min="1"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
        <label>
          Travel date
          <input
            form="preview-only"
            type="date"
            min={start}
            max={end}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <div className="rounded-xl bg-muted p-4" aria-live="polite">
        <p className="text-sm">{v.label}</p>
        {quote ? (
          <>
            <strong className="text-xl">
              {money(quote.amount / 100)} total
            </strong>{" "}
            · {money(quote.amount / 100 / guests)} per person{rates && <div>Partner net · {money(Number(rates[choice][quote.index]))} per person · {money(Number(rates[choice][quote.index])*guests)} total</div>}
          </>
        ) : (
          <strong>{reason}</strong>
        )}
      </div>
      <p className="text-sm">
        Contract rates per person · {start} – {end}
        {net ? " · Retail includes 20% markup" : ""}
      </p>
      <table>
        <thead>
          <tr>
            <th>Travellers</th>
            {net && <th>Partner net ฿</th>}
            <th>Retail</th>
            <th>Group total</th>
          </tr>
        </thead>
        <tbody>
          {v.bands.map((band, j) => (
            <tr key={band} aria-selected={quote?.index === j}>
              <td>
                <button
                  type="button"
                  title="Preview this group size"
                  onClick={() => setCount(band.split("-")[0])}
                >
                  {band}
                </button>
              </td>
              {rates && (
                <td>
                  {owner ? (
                    <input
                      aria-label={"Net THB for " + band + " travellers"}
                      inputMode="numeric"
                      type="number"
                      min="1"
                      max="500000"
                      required
                      value={rates[choice][j]}
                      onChange={(e) =>
                        setRates(
                          rates.map((row, i) =>
                            i === choice
                              ? row.map((n, k) =>
                                  k === j ? e.target.value : n,
                                )
                              : row,
                          ),
                        )
                      }
                    />
                  ) : (
                    rates[choice][j]
                  )}
                </td>
              )}
              <td>{prices[j] > 0 ? money(prices[j]) : "Pending"}</td>
              <td>{quote?.index === j ? money(quote.amount / 100) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {owner && (
        <>
          {rates?.map((row, i) =>
            row.map((n, j) => (
              <input
                key={i + "-" + j}
                name={"net-" + i + "-" + j}
                type="hidden"
                value={n}
              />
            )),
          )}
          {invalid >= 0 && (
            <p role="alert">
              Enter a whole net rate from ฿1 to ฿500,000 before switching
              services.
            </p>
          )}
          <p className="text-sm">
            Group sizes already determine the retail rate. Optional rules apply
            to every service after markup.
          </p>
          <GroupPricing contract initial={policy} onChange={setPolicy} />
        </>
      )}
    </section>
  );
}
