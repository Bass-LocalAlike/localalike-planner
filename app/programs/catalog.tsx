"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { SlidersHorizontal, Users, MapPin } from "lucide-react";
import { useSalesFilter } from "../sales/workspace-nav";
export type Offer = {
  slug: string;
  title: string;
  group: boolean;
  place: string;
  region: string;
  category: string;
  state: string;
  method: string; booking:string;
  ready: boolean;
  image?: string;
  summary: string;
  keywords: string;
};
type Filters = {
  q: string;
  category: string;
  region: string;
  status: string;
  rates: string;
  method: string; booking:string;
};
const empty: Filters = {
  q: "",
  category: "",
  region: "",
  status: "",
  rates: "",
  method: "",booking:"",
};
export function Catalog({
  rows,
  account,
  partners,create,
  initial,
}: {
  rows: Offer[][];
  account: string;
  partners?:boolean; create: boolean;
  initial: Partial<Filters> & { page?: string };
}) {
  const router = useRouter(),
    [pending, start] = useTransition();
  const [saved, remember] = useSalesFilter(account + ":unifiedCatalog", "");
  const [local, set] = useState<Filters | null>(null);
  const [page, jump] = useState(Math.max(1, Number(initial.page) || 1));
  const explicit = Object.keys(initial).some((k) => k !== "page");
  let filters = { ...empty, ...initial };
  if (!explicit && saved)
    try {
      filters = { ...empty, ...JSON.parse(saved) };
    } catch {}
  const f = local || filters;
  const [more,setMore]=useState(false);
  const extra=[f.method,f.booking,f.rates].filter(Boolean).length;
  function change(next: Filters) {
    set(next);
    remember(JSON.stringify(next));
    jump(1);
  }
  const matches = rows
    .map((offers) =>
      offers.filter(
        (o) =>
          (!f.category || o.category === f.category) &&
          (!f.region || o.region === f.region) &&
          (!f.status || o.state === f.status) &&
          (!f.booking || o.booking===f.booking) && (!f.method || o.method === f.method) &&
          (!f.rates || o.ready === (f.rates === "ready")) &&
          [o.title, o.slug, o.region, o.place, o.keywords, offers[0].title]
            .join(" ")
            .toLowerCase()
            .includes(f.q.trim().toLowerCase()),
      ),
    )
    .filter((a) => a.length);
  const count = Math.max(1, Math.ceil(matches.length / 20)),
    current = Math.min(count, page);
  function open(o?: Offer, pricing = false) {
    const params = new URLSearchParams();
    if (o) params.set(o.group ? "at" : "trip", o.slug);
    else params.set("create", "1");
    if (pricing) params.set("panel", "Pricing");
    start(() => router.replace("/programs?" + params, { scroll: false }));
  }
  const select = (
    key: Exclude<keyof Filters, "q">,
    title: string,
    options: string[],
  ) => (
    <select
      aria-label={title}
      value={f[key]}
      onChange={(e) => change({ ...f, [key]: e.target.value })}
    >
      <option value="">{title}</option>
      {Array.from(new Set([...options, f[key]]))
        .filter(Boolean)
        .sort()
        .map((v) => (
          <option key={v} value={v}>
            {key === "rates"
              ? v === "ready"
                ? "Has rates"
                : "Needs rates"
              : v}
          </option>
        ))}
    </select>
  );
  const offers = rows.flat();
  return (
    <>
      <div className="sales-heading">
        <h2 className="mr-auto">
          Programs{" "}
          <small className="text-muted-foreground" role="status">
            {pending ? "Opening program…" : `${matches.length} of ${rows.length}`}
          </small>
        </h2>
        {partners&&<Link prefetch={false} href="/programs/partners" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted"><Users size={16}/>Manage partners</Link>}
        {create && (
          <Button disabled={pending} onClick={() => open()}>
            + New program
          </Button>
        )}
      </div>
      <div className="trip-controls program-filter">
        <input
          type="search"
          aria-label="Search programs"
          placeholder="Program, destination or code"
          value={f.q}
          onChange={(e) => change({ ...f, q: e.target.value })}
        />
        {select(
          "category",
          "All categories",
          offers.map((o) => o.category),
        )}
        {select(
          "region",
          "All regions",
          offers.map((o) => o.region),
        )}
        {select(
          "status",
          "All statuses",
          offers.map((o) => o.state),
        )}
        <Button variant="outline" aria-expanded={more} aria-controls="rate-filters" onClick={()=>setMore(!more)}><SlidersHorizontal/>Pricing filters{extra?" · "+extra:""}</Button>
        <Button variant="ghost" onClick={() => change(empty)}>
          Reset
        </Button>
        <div id="rate-filters" hidden={!more}>
        {select(
          "method",
          "All pricing",
          offers.map((o) => o.method),
        )}
        {select("booking","All booking methods", offers.map(o=>o.booking))}{select("rates", "All rates", ["ready", "missing"])}
        </div>
      </div>
      {matches.slice((current - 1) * 20, current * 20).map(([o, ...other]) => (
        <div className="program-listing" key={o.slug}>
          <button
            type="button"
            className="trip-row"
            disabled={pending}
            onClick={() => open(o)}
          >
            {o.image ? <img src={o.image} alt="" loading="lazy" /> : <MapPin />}
            <span className="flex-1">
              <strong>{o.title}</strong>
              <small>
                {[
                  o.category,
                  o.place || o.region,
                  o.method,o.booking,
                  o.summary,
                  other.length ? other.length + " related" : "",
                  !o.ready ? "Rates pending" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <span className="trip-state" data-status={o.state}>
              {o.state}
            </span>
          </button>
          <Button
            variant="outline"
            disabled={pending}
            aria-label={"Pricing for " + o.title}
            onClick={() => open(o, true)}
          >
            Pricing
          </Button>
        </div>
      ))}
      {!matches.length && (
        <p>
          No matching programs.{" "}
          <button className="underline" onClick={() => change(empty)}>
            Clear filters
          </button>
        </p>
      )}
      {count > 1 && (
        <nav
          aria-label="Pages of programs"
          className="flex items-center justify-between"
        >
          <Button
            variant="outline"
            disabled={current === 1}
            onClick={() => jump(current - 1)}
          >
            Previous
          </Button>
          Page {current} / {count}
          <Button
            variant="outline"
            disabled={current === count}
            onClick={() => jump(current + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
