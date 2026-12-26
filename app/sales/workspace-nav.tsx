"use client";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { Map, CalendarDays, Inbox, FileText, TicketsPlane } from "lucide-react";
import "./workspace-nav.css";

const sections = [
  ["Tour Programs", "Programs", "/programs", Map],
  ["Join Tour", "Departures", "/programs/departures", CalendarDays],
  ["Sales Pipeline", "Requests", "/pipeline", Inbox],
  ["Proposals & Quotations", "Quotations", "/quotations", FileText],
  ["Bookings", "Bookings", "/bookings", TicketsPlane],
] as const;
type Section = (typeof sections)[number][0];

// Per-tab preferences only. Never use remembered state for access or order selection.
export function useSalesFilter(key: string, initial: string) {
  const [state, set] = useState({ key: "", value: initial });
  useLayoutEffect(() => {
    if (!key) return;
    try {
      const saved = sessionStorage.getItem("sales:" + key);
      if (saved !== null) set({ key, value: saved });
    } catch {}
  }, [key]);
  return [
    state.key === key ? state.value : initial,
    (value: string) => {
      set({ key, value });
      if (key)
        try {
          sessionStorage.setItem("sales:" + key, value);
        } catch {}
    },
  ] as const;
}
export function SalesNav({
  page,
  account,
  allowed,
  navigate,
  groups = false,
}: {
  page: Section;
  account: string;
  allowed: (id: Section) => boolean;
  navigate?: (id: Section) => void;
  groups?: boolean;
}) {
  const [catalog, remember] = useSalesFilter(
    account ? account + ":catalog" : "",
    "",
  );
  useLayoutEffect(() => {
    if (page !== "Tour Programs" || !account) return;
    const params = new URLSearchParams();
    if (groups) {
      params.set("catalog", "groups");
      const query = new URLSearchParams(location.search);
      for (const key of ["q", "status", "page", "region", "rates"])
        if (query.has(key)) params.set(key, query.get(key)!);
    }
    remember(params.toString());
  }, [
    page,
    groups,
    account,
    typeof window === "undefined" ? "" : window.location.search,
  ]);
  return (
    <nav aria-label="Sales workspace" className="sales-workspace-nav">
      {sections
        .filter(([id]) => allowed(id))
        .map(([id, label, path, Icon]) => (
          <Link prefetch={false}
            key={id}
            href={
              id === "Tour Programs" && catalog ? path + "?" + catalog : path
            }
            aria-current={id === page ? "page" : undefined}
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              )
                return;
              if (page === id) {
                event.preventDefault();
                return;
              }
              if (navigate && id !== "Tour Programs" && id !== "Join Tour") {
                event.preventDefault();
                navigate(id);
              }
            }}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </Link>
        ))}
    </nav>
  );
}
