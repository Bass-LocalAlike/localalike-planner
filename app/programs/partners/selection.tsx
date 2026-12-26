"use client";
import { useState } from "react";
export function Selection({
  people,
  saved,
}: {
  people: { id: string; label: string }[];
  saved?: string[];
}) {
  const [all, setAll] = useState(saved === undefined);
  return (
    <fieldset className="space-y-2 py-3">
      <legend className="font-semibold">Allowed partners</legend>
      <label className="flex gap-2">
        <input
          name="all"
          type="checkbox"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />
        Select all · including future approved accounts
      </label>
      {people.map((p) => (
        <label key={p.id} className="flex gap-2 break-all">
          <input
            type="checkbox"
            name="person"
            value={p.id}
            disabled={all}
            defaultChecked={saved?.includes(p.id) ?? true}
          />
          {p.label}
        </label>
      ))}
      {!all && (
        <small>
          Leave everyone unchecked to restrict this program to direct sales.
        </small>
      )}
    </fieldset>
  );
}
