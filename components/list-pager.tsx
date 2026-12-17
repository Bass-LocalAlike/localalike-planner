"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/chevron";
import { Button } from "@/components/ui/button";

import { LIST_PAGE_SIZE, pageWindow } from "@/lib/list-pager";

/**
 * Shows a long list one page at a time so only `size` rows are drawn. `resetKey` is any value
 * that changes when the list is a different list (filters, search, view): the pager then
 * returns to the first page. A shorter list never leaves the reader on an empty page.
 */
export function usePagedList<T>(items: readonly T[], resetKey: unknown = "", size = LIST_PAGE_SIZE) {
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [resetKey]);
  const view = pageWindow(items.length, page, size);
  const visible = useMemo(() => items.slice(view.start, view.end), [items, view.start, view.end]);
  return { visible, total: items.length, ...view, setPage };
}

export function ListPager({ pager, label = "records", onChange }: { pager: { total: number; page: number; pages: number; from: number; to: number; setPage: (page: number) => void }; label?: string; onChange?: () => void }) {
  if (pager.pages <= 1) return null;
  const go = (next: number) => { pager.setPage(next); onChange?.(); };
  return <nav className="list-pager" aria-label={`Pages of ${label}`}>
    <span aria-live="polite">{pager.from}–{pager.to} of {pager.total} {label}</span>
    <Button variant="outline" size="sm" disabled={pager.page === 0} onClick={() => go(pager.page - 1)}><ChevronLeft/> Previous</Button>
    <span className="list-pager-count">Page {pager.page + 1} / {pager.pages}</span>
    <Button variant="outline" size="sm" disabled={pager.page >= pager.pages - 1} onClick={() => go(pager.page + 1)}>Next <ChevronRight/></Button>
  </nav>;
}
