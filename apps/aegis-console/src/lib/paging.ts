/** Every table in the console shows this many rows per page. */
export const PAGE_SIZE = 20;

/** the most rows the API skips (`offset`): a longer list ends there */
const OFFSET_MAX = 1_000_000;
/** how many pages a list of the API has; an empty one has one */
export const pagesOf = (total: number) => Math.max(1, Math.ceil(Math.min(total, OFFSET_MAX + PAGE_SIZE) / PAGE_SIZE));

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
