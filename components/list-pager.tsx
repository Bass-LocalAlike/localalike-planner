"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/chevron";
import { Button } from "@/components/ui/button";

import { LIST_PAGE_SIZE, pageWindow } from "@/lib/list-pager";

const PAGE_CHANGE_MS = 280;

/**
 * Shows a long list one page at a time so only `size` rows are drawn. `resetKey` is any value
 * that changes when the list is a different list (filters, search, view): the pager then
 * returns to the first page. A shorter list never leaves the reader on an empty page.
 */
export function usePagedList<T>(items: readonly T[], resetKey: unknown = "", size = LIST_PAGE_SIZE) {
  const [page, setPageNow] = useState(0), [busy, setBusy] = useState(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setPageNow(0); }, [resetKey]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // A page change holds the current rows dimmed for a moment, so the change reads as a load rather than a flicker.
  const setPage = useCallback((next: number) => {
    if (timer.current) clearTimeout(timer.current);
    const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { setPageNow(next); return; }
    setBusy(true);
    timer.current = setTimeout(() => { setPageNow(next); setBusy(false); timer.current = null; }, PAGE_CHANGE_MS);
  }, []);
  const view = pageWindow(items.length, page, size);
  const visible = useMemo(() => items.slice(view.start, view.end), [items, view.start, view.end]);
  return { visible, total: items.length, ...view, setPage, busy };
}

export function ListPager({ pager, label = "records", onChange }: { pager: { total: number; page: number; pages: number; from: number; to: number; setPage: (page: number) => void; busy?: boolean }; label?: string; onChange?: () => void }) {
  if (pager.pages <= 1) return null;
  const go = (next: number) => { pager.setPage(next); onChange?.(); };
  return <nav className="list-pager" aria-label={`Pages of ${label}`} aria-busy={pager.busy || undefined}>
    <span aria-live="polite">{pager.busy ? <><i className="list-pager-spinner" aria-hidden/>Loading…</> : <>{pager.from}–{pager.to} of {pager.total} {label}</>}</span>
    <Button variant="outline" size="sm" disabled={pager.busy || pager.page === 0} onClick={() => go(pager.page - 1)}><ChevronLeft/> Previous</Button>
    <span className="list-pager-count">Page {pager.page + 1} / {pager.pages}</span>
    <Button variant="outline" size="sm" disabled={pager.busy || pager.page >= pager.pages - 1} onClick={() => go(pager.page + 1)}>Next <ChevronRight/></Button>
  </nav>;
}
