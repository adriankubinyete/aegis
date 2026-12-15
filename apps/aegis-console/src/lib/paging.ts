/** Every table in the console shows this many rows per page. */
export const PAGE_SIZE = 15;

export interface Page<T> {
  items: T[];
  /** 0-based, clamped to the existing pages */
  page: number;
  pages: number;
  /** 1-based positions of the first and last row shown; 0 when the list is empty */
  from: number;
  to: number;
  total: number;
}

/** One page of `rows`. A page out of range is clamped (a filter may shrink the list under the current page). */
export function paginate<T>(rows: readonly T[], page: number, size = PAGE_SIZE): Page<T> {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(0, Math.trunc(page) || 0), pages - 1);
  const start = p * size;
  const items = rows.slice(start, start + size);
  return { items, page: p, pages, from: total === 0 ? 0 : start + 1, to: start + items.length, total };
}
