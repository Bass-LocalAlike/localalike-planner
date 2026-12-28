"use client";
import { askConfirm, tell } from "@/components/ui/ask";
import {DateInput} from '@/components/ui/date-input';
import { ProgrammeList, type Actions } from "./programme-list";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Copy, Users, ExternalLink, Plus } from "lucide-react";
type Grant = {
  email: string;
  name: string | null;
  organization: string | null;
  teammates: number;
  expires: string;
  audience: string;
  pending: number;
};
type Action = (data: FormData) => Promise<void>;
const portal = "https://office.localalike.com/partner-rates";
function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button disabled={pending}>{pending ? "Saving…" : label}</Button>;
}
function Fields({ today, g }: { today: string; g?: Grant }) {
  return (
    <>
      {g ? (
        <input type="hidden" name="email" value={g.email} />
      ) : (
        <label>
          Google account
          <input
            required
            type="email"
            name="email"
            placeholder="Partner email"
          />
        </label>
      )}
      <label>
        Account type
        <select name="type" defaultValue={g?.audience}>
          <option>Hotel</option>
          <option>Partner</option>
        </select>
      </label>
      <label>
        Access until
        <DateInput
          type="date"
          name="expires"
          min={today}
          max="2027-10-31"
          defaultValue={g && g.expires >= today ? g.expires : ""}
          required
        />
      </label>
      <Submit label={g ? "Save access" : "Grant access"} />
    </>
  );
}
function state(g: Grant, today: string) {
  const days = (Date.parse(g.expires) - Date.parse(today)) / 86400000;
  return days < 0
    ? "Expired"
    : days <= 30
      ? "Expires within 30 days"
      : "Active";
}
export function Directory({
  grants,
  today,
  manage,
  verify,
  catalogue,
  saveProgramme,
}: Actions & {
  grants: Grant[];
  today: string;
  manage: Action;
  verify: Action;
}) {
  const [opened, open] = useState<string[]>([]);
  const [query, search] = useState(""),
    [filter, choose] = useState("All accounts"),
    [copy, setCopy] = useState("Copy link");
  const rows = grants.filter(
    (g) =>
      [g.organization, g.name, g.email, g.audience]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "All accounts" || filter === state(g, today)),
  );
  return (
    <section className="partner-book">
      <header className="flex flex-wrap items-center gap-3">
        <Users size={19} />
        <h2 className="mr-auto font-semibold">
          Partner organizations ·{" "}
          {grants.filter((g) => g.expires >= today).length} of {grants.length}{" "}
          current
        </h2>
        <a
          className="inline-flex items-center gap-1 text-primary"
          href={portal}
          target="_blank"
          rel="noreferrer"
        >
          Partner Studio <ExternalLink size={14} />
        </a>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(portal);
              setCopy("Link copied");
            } catch {
              setCopy("Copy manually");
            }
          }}
        >
          <Copy size={15} />
          <span role="status">{copy}</span>
        </Button>
        {copy === "Copy manually" && (
          <input
            aria-label="Share link"
            readOnly
            value={portal}
            onFocus={(e) => e.target.select()}
          />
        )}
      </header>
      <p className="text-sm text-muted-foreground">
        Approved Google accounts can see net rates for eligible programs. Review
        restrictions in Program access.
      </p>
      <details className="rounded-xl border bg-muted/30 p-3">
        <summary className="cursor-pointer font-medium">
          <Plus className="inline" size={16} /> Add reseller
        </summary>
        <form
          action={manage}
          className="partner-fields"
          onSubmit={(e) => {
            const email = String(new FormData(e.currentTarget).get("email"))
              .trim()
              .toLowerCase();
            if (grants.some((g) => g.email === email)) {
              e.preventDefault();
              search(email);
              choose("All accounts");
              e.currentTarget.closest("details")!.open = false;
              void tell("Account already listed. Use Manage to update access.");
            }
          }}
        >
          <Fields today={today} />
        </form>
      </details>
      <div className="flex flex-wrap gap-2">
        <input
          className="min-w-0 basis-56 grow"
          type="search"
          aria-label="Search resellers"
          placeholder="Search name, email or type"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Access status"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {["All accounts", "Active", "Expires within 30 days", "Expired"].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      </div>
      <div className="divide-y rounded-xl border">
        {!rows.length && (
          <p className="p-4 text-muted-foreground">
            {grants.length
              ? "No matching resellers."
              : "Add a reseller to give them access to net rates."}
          </p>
        )}
        {grants.map((g) => (
          <article
            style={rows.includes(g) ? undefined : { display: "none" }}
            key={g.email}
            className="partner-entry"
          >
            <div>
              <strong>{g.organization || g.name || g.email}</strong>
              <small>Main admin · {g.email}</small>
              {g.expires >= today && !g.name && (
                <small>
                  Rates only · Confirm a business name under Manage to enable
                  booking.
                </small>
              )}
              {g.expires >= today && (
                <a
                  className="block underline"
                  href={
                    "/programs/partners?view=rates&org=" +
                    encodeURIComponent(g.email)
                  }
                >
                  Rate agreement →
                </a>
              )}
              <small>
                {g.audience} · Team of {1 + g.teammates}
              </small>
            </div>
            <div>
              <span
                className={
                  state(g, today) === "Active"
                    ? "text-primary"
                    : "font-semibold"
                }
              >
                {state(g, today)}
              </span>
              <small>
                {new Intl.DateTimeFormat("en-GB", {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }).format(new Date(g.expires))}
              </small>
            </div>
            {g.pending ? (
              <a href="#hotel-sales" className="text-primary">
                {g.pending} pending
              </a>
            ) : (
              <small>No pending bookings listed</small>
            )}
            <details
              onToggle={(e) => {
                if (e.currentTarget.open && !opened.includes(g.email))
                  open((ids) => [...ids, g.email]);
              }}
            >
              <summary className="cursor-pointer font-medium">Manage</summary>
              <div className="partner-edit">
                {opened.includes(g.email) &&
                  (g.expires >= today ? (
                    <ProgrammeList
                      email={g.email}
                      catalogue={catalogue}
                      saveProgramme={saveProgramme}
                    />
                  ) : (
                    <p className="w-full">
                      Renew access to edit program sales.
                    </p>
                  ))}
                <form action={manage} className="partner-fields">
                  <Fields today={today} g={g} />
                </form>
                {g.expires >= today && (
                  <form action={verify} className="partner-fields">
                    <input type="hidden" name="email" value={g.email} />
                    <label>
                      Approved guest-facing business name
                      <input
                        name="name"
                        required
                        maxLength={90}
                        pattern=".*\S.*"
                        defaultValue={g.name || g.organization || ""}
                      />
                    </label>
                    <Submit
                      label={
                        g.name ? "Save name" : "Confirm name and enable booking"
                      }
                    />
                  </form>
                )}
                <form
                  action={manage}
                  onSubmit={async (e) => {
                    const form = e.currentTarget;
                    if (form.dataset.agreed) {
                      delete form.dataset.agreed;
                      return;
                    }
                    e.preventDefault();
                    if (await askConfirm("Revoke net rate access for " + g.email + "?", "Revoke access", true)) {
                      form.dataset.agreed = "1";
                      form.requestSubmit();
                    }
                  }}
                >
                  <input type="hidden" name="email" value={g.email} />
                  <input type="hidden" name="type" value="Remove" />
                  <Button variant="outline" className="text-destructive">
                    Revoke access
                  </Button>
                </form>
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
