"use client";
import { askConfirm } from "@/components/ui/ask";
import {contractPrice} from "@/lib/website/group-price";
import { useState } from "react";
import type { Trip } from "@/lib/website/model";
export default function ProgramPicker({
  apply,
  guests,
  day,
}: {
  apply?: (trip: Trip) => void;
  guests?: number;
  day?: string;
}) {
  const [items, set] = useState<Trip[]>([]),
    [message, status] = useState("");
  return (
    <div>
      {!items.length ? (
        <button
          type="button"
          className="rounded-lg border px-3 py-2"
          onClick={async () => {
            try {
              const r = await fetch("/api/programs");
              if (!r.ok) throw Error();
              const data = (await r.json()) as Trip[];
              set(data);
              status(data.length ? "" : "No published programs");
            } catch {
              status("Programs unavailable. Try again.");
            }
          }}
        >
          Use standard program
        </button>
      ) : (
        <select
          className="max-w-full"
          aria-label="Standard tour program"
          value=""
          onChange={async (e) => {
            const [a, b] = e.target.value.split(":").map(Number),
              t = items[a];
            if (!t?.group) return;
            if (apply) {
              apply(t);
              return;
            }
            const form = e.currentTarget.form,
              v = t.group.variants[b];
            if (
              !guests ||
              !form ||
              !day ||
              day < t.group.start ||
              day > t.group.end
            ) {
              status("Check travel date and group size.");
              return;
            }
            let quote;
            try { quote=contractPrice(v,guests,day,t.pricing); }
            catch { status("Custom quotation required for this group.");return; }
            if (!quote) {
              status("Group size outside program capacity.");
              return;
            }
            if (
              !(await askConfirm(
                "Replace the draft title, itinerary and total? Review photos and attachments before sharing.",
                "Replace draft",
              ))
            )
              return;
            for (const [name, value] of Object.entries({
              title: t.title,
              body: v.label + "\n\n" + t.description,
              amount: String(quote.amount / 100),
            })) {
              const field = form.elements.namedItem(name) as HTMLInputElement;
              field.value = value;
            }
            status("Draft updated. Review photos and any attached PDF.");
          }}
        >
          <option disabled value="">
            Choose program and service
          </option>
          {items.map((t, i) =>
            apply ? (
              <option key={t.slug} value={i + ":0"}>
                {t.title}
              </option>
            ) : (
              <optgroup key={t.slug} label={t.title}>
                {t.group?.variants.map((v, j) => (
                  <option key={j} value={i + ":" + j}>
                    {v.label}
                  </option>
                ))}
              </optgroup>
            ),
          )}
        </select>
      )}
      <small role="status">{message}</small>
    </div>
  );
}
