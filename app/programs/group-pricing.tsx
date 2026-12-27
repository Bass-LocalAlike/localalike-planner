"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  validatePolicy,
  type Policy,
  type Tier,
} from "@/lib/website/group-price";

export default function GroupPricing({
  initial,
  onChange,
  mixed = false,
  contract = false,
  changed,
}: {
  initial?: Policy;
  onChange?: (value: Policy | undefined) => void;
  mixed?: boolean;
  contract?: boolean;
  changed?:()=>void;
}) {
  const [local, update] = useState(initial),
    [cost, setCost] = useState(""),
    [margin, setMargin] = useState("");
  const value = onChange ? initial : local;
  const set = (v:Policy|undefined)=>{(onChange??update)(v);changed?.()};
  const limit = onChange && !contract ? 20 : 10000;
  const change = (part: Partial<Policy>) => value && set({ ...value, ...part });
  const tier = (i: number, part: Partial<Tier>) =>
    change({
      tiers: value!.tiers.map((row, j) =>
        j === i ? { ...row, ...part } : row,
      ),
    });
  const floor =
    Math.ceil((Number(cost) * 10000) / (100 - Number(margin))) / 100;
  let issue = "";
  try {
    validatePolicy(value, limit, mixed);
  } catch (e) {
    issue = (e as Error).message;
  }
  return (
    <fieldset className="wide space-y-3 rounded-xl border p-4 text-sm">
      <legend className="px-1 font-semibold">{contract ? "Additional pricing rules" : "Group pricing"}</legend>
      {(!onChange || contract) && (
        <input
          type="hidden"
          form={contract?"program-edit":undefined} name="pricing"
          value={JSON.stringify(value ?? null)}
        />
      )}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) =>
            set(
              e.target.checked
                ? {
                    tiers: [{ from: 2, date: "", mode: "percent", value: 0 }],
                    cap: 0,
                    floor: 0,
                    stack: false,
                  }
                : undefined,
            )
          }
        />{" "}
        Use group tiers
      </label>
      {!value ? (
        <p>Existing prices apply.</p>
      ) : (
        <>
          <p>
            From sets the minimum group size. A dated tier replaces the default tiers for that departure.
          </p>
          <div className="flex flex-wrap gap-3">
            <label>
              Maximum discount %
              <Input
                type="number"
                min="0"
                max="99.99"
                step=".01"
                value={value.cap}
                onChange={(e) => change({ cap: Number(e.target.value) })}
              />
            </label>
            <label>
              Minimum THB per person
              <Input
                type="number"
                min="0"
                step=".01"
                value={value.floor}
                onChange={(e) => change({ floor: Number(e.target.value) })}
              />
            </label>
          </div>
          <details>
            <summary className="cursor-pointer">
              Calculate minimum from cost and margin
            </summary>
            <div className="flex flex-wrap items-end gap-2 py-2">
              <label>
                Cost per person
                <Input
                  type="number"
                  min="0"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                />
              </label>
              <label>
                Minimum margin %
                <Input
                  type="number"
                  min="0"
                  max="99"
                  value={margin}
                  onChange={(e) => setMargin(e.target.value)}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={
                  !cost ||
                  !margin ||
                  Number(cost) <= 0 ||
                  Number(margin) < 0 ||
                  Number(margin) >= 100
                }
                onClick={() => change({ floor })}
              >
                Apply ฿{Number.isFinite(floor) ? floor : "—"}
              </Button>
            </div>
            Only the minimum price is saved. Recalculate when costs change.
          </details>
          {value.tiers.map((row, i) => (
            <div
              key={i}
              className="flex flex-wrap items-end gap-2 border-t pt-2"
            >
              <label className="w-24">
                From
                <Input
                  type="number"
                  min={1}
                  max={limit}
                  value={row.from}
                  onChange={(e) => tier(i, { from: Number(e.target.value) })}
                />
              </label>
              <label>
                Departure
                <Input
                  type="date"
                  value={row.date}
                  onChange={(e) => tier(i, { date: e.target.value })}
                />
              </label>
              <label>
                Pricing
                <select
                  className="block h-9 rounded-lg border bg-background px-2"
                  value={row.mode}
                  onChange={(e) =>
                    tier(i, { mode: e.target.value as Tier["mode"], value: 0 })
                  }
                >
                  <option value="fixed">Base rate</option>
                  <option value="percent">Discount %</option>
                  <option disabled={mixed} value="price">
                    THB per person
                  </option>
                  <option value="quote">Request a quote</option>
                </select>
              </label>
              {["price", "percent"].includes(row.mode) && (
                <label className="w-28">
                  {row.mode === "price" ? "THB" : "% off"}
                  <Input
                    type="number"
                    min="0"
                    step=".01"
                    value={row.value}
                    onChange={(e) => tier(i, { value: Number(e.target.value) })}
                  />
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  change({ tiers: value.tiers.filter((_, j) => i !== j) })
                }
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              change({
                tiers: [
                  ...value.tiers,
                  {
                    from: (value.tiers.at(-1)?.from ?? 0) + 1,
                    date: value.tiers.at(-1)?.date ?? "",
                    mode: "percent",
                    value: 0,
                  },
                ],
              })
            }
          >
            Add tier
          </Button>
          {onChange && !contract && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={value.stack}
                onChange={(e) => change({ stack: e.target.checked })}
              />{" "}
              Allow coupons and points with group discounts
            </label>
          )}
          <p>
            Below the minimum or above the discount limit, travellers must
            request a quote.{" "}
            {mixed
              ? "Percentage discounts apply to the combined traveller rates."
              : ""}
          </p>
          {issue && (
            <p role="alert" className="text-destructive">
              {issue}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
