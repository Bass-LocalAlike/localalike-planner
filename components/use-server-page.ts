"use client";
import { useCallback, useEffect, useState } from "react";

/** A value that settles `ms` after it stops changing, so typing does not send a request per key. */
export function useSettled<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
}

/** Page number that belongs to one set of filters: when `filters` changes it is the first page again. */
export function useFilteredPage(filters: string) {
  const [at, setAt] = useState({ filters, page: 0 });
  return [at.filters === filters ? at.page : 0, useCallback((page: number) => setAt({ filters, page }), [filters])] as const;
}

/**
 * Reads one page of a list from the server. The rows on screen stay until the next ones arrive,
 * so changing page does not blank the list, and a reply that was overtaken is dropped.
 */
export function useServerPage<T extends object>(url: string, failed: string) {
  const [state, setState] = useState<{ key: string; body: T | null; error: string }>({ key: "", body: null, error: "" }), [turn, setTurn] = useState(0);
  const key = `${turn} ${url}`;
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal }), body = await response.json().catch(() => null) as (T & { error?: string }) | null;
        if (controller.signal.aborted) return;
        if (!response.ok || !body) setState((old) => ({ ...old, key, error: body?.error || failed }));
        else setState({ key, body, error: "" });
      } catch { if (!controller.signal.aborted) setState((old) => ({ ...old, key, error: failed })); }
    })();
    return () => controller.abort();
  }, [key, url, failed]);
  return { body: state.body, error: state.key === key ? state.error : "", loading: state.key !== key, reload: useCallback(() => setTurn((value) => value + 1), []) };
}
