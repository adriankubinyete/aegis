// Lists paged by the API, one numbered page on screen at a time (offset). A new search or filter starts over from the
// first page; the search waits for the typing to pause.
import { useEffect, useRef, useState } from "react";
import { PAGE_SIZE, pagesOf } from "./paging";
import { useDebounced } from "./search";

export type Page<T> = { items: T[]; total: number };
export type PageArgs = { limit: number; offset: number; q?: string };

/**
 * `fetch` gets the page arguments; `deps` are the filters (a change starts over). `loading` is a new list (the rows go
 * away); `turning` is another page of the same one (the rows stay until it arrives).
 */
export function usePagedList<T>(fetch: (args: PageArgs) => Promise<Page<T>>, deps: unknown[], q = "") {
  const search = useDebounced(q.trim(), 300);
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [turning, setTurning] = useState(false);
  const [error, setError] = useState<unknown>();
  const [tick, setTick] = useState(0);
  const run = useRef(0);
  /** the page asked for last: on screen, or on its way */
  const wanted = useRef(0);
  const key = JSON.stringify([search, ...deps]);
  const loadedKey = useRef(key);

  const open = (target: number, busy: (on: boolean) => void) => {
    const mine = ++run.current;
    wanted.current = target;
    busy(true);
    setError(undefined);
    fetch({ limit: PAGE_SIZE, offset: target * PAGE_SIZE, q: search || undefined })
      .then((p) => {
        if (mine !== run.current) return; // an older search answered late
        // the list shrank under this page (rows were deleted): its last page now
        if (!p.items.length && target > 0) return open(Math.min(target, pagesOf(p.total)) - 1, busy);
        setItems(p.items);
        setPage(target);
        setTotal(p.total);
      })
      .catch((e) => {
        if (mine !== run.current) return;
        wanted.current = page; // the rows on screen are still that page's
        setError(e);
      })
      .finally(() => mine === run.current && (setLoading(false), setTurning(false)));
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the filters' content and the reload tick
  useEffect(() => {
    const same = loadedKey.current === key;
    loadedKey.current = key;
    open(same ? page : 0, setLoading);
  }, [key, tick]);

  const pages = pagesOf(total ?? 0);
  const go = (n: number) => {
    const target = Math.min(Math.max(0, n), pages - 1);
    if (!loading && target !== wanted.current) open(target, setTurning); // the last page asked for wins
  };
  return {
    items,
    total,
    page,
    pages,
    from: page * PAGE_SIZE + 1,
    to: page * PAGE_SIZE + items.length,
    loading,
    turning,
    error,
    go,
    reload: () => setTick((t) => t + 1),
    data: loading ? undefined : items,
  };
}
export type PagedList<T> = ReturnType<typeof usePagedList<T>>;
