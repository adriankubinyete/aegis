// Lists paged by the API (keyset): the first page, then "more" pages appended as the person reaches the end. A new
// search or filter starts over from the first page; the search waits for the typing to pause.
import { useCallback, useEffect, useRef, useState } from "react";
import { useDebounced } from "./search";

export type Page<T> = { items: T[]; nextCursor: string | null; total: number };
export type PageArgs = { limit: number; cursor?: string; q?: string };

export const PAGE_LIMIT = 50;
/** the most one call may ask for (the API's limit) */
export const LOOKUP_LIMIT = 200;

/**
 * \`fetch\` gets the page arguments; \`deps\` are the filters (a change starts over). Returns what is loaded so far, the
 * total, and \`loadMore\` (a no-op when there is nothing more or a page is on its way).
 */
export function usePagedList<T>(fetch: (args: PageArgs) => Promise<Page<T>>, deps: unknown[], q = "") {
  const search = useDebounced(q.trim(), 300);
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>();
  const [tick, setTick] = useState(0);
  const run = useRef(0);
  const fetchRef = useRef(fetch);
  fetchRef.current = fetch;
  const key = JSON.stringify([search, ...deps]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the filters' content and the reload tick
  useEffect(() => {
    const mine = ++run.current;
    setLoading(true);
    setError(undefined);
    fetchRef
      .current({ limit: PAGE_LIMIT, q: search || undefined })
      .then((p) => {
        if (mine !== run.current) return; // an older search answered late
        setItems(p.items);
        setCursor(p.nextCursor);
        setTotal(p.total);
      })
      .catch((e) => mine === run.current && setError(e))
      .finally(() => mine === run.current && setLoading(false));
  }, [key, tick]);

  const loadMore = useCallback(() => {
    if (!cursor || loadingMore || loading) return;
    const mine = run.current;
    setLoadingMore(true);
    fetchRef
      .current({ limit: PAGE_LIMIT, cursor, q: search || undefined })
      .then((p) => {
        if (mine !== run.current) return;
        setItems((xs) => [...xs, ...p.items]);
        setCursor(p.nextCursor);
        setTotal(p.total);
      })
      .catch((e) => mine === run.current && setError(e))
      .finally(() => setLoadingMore(false));
  }, [cursor, loadingMore, loading, search]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { items, total, loading, loadingMore, error, hasMore: !!cursor, loadMore, reload, data: loading ? undefined : items };
}
export type PagedList<T> = ReturnType<typeof usePagedList<T>>;
