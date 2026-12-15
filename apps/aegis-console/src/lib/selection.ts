// Row selection for a table: a set of ids; "all" means every row of the current page. Ids that leave the list (a
// delete, a filter) leave the selection too, so a bulk action never acts on rows the person no longer sees.
import { useEffect, useState } from "react";

export function useSelection(visibleIds: string[]) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const key = visibleIds.join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the visible ids' content
  useEffect(() => setSel((s) => new Set([...s].filter((id) => visibleIds.includes(id)))), [key]);
  const all = visibleIds.length > 0 && visibleIds.every((id) => sel.has(id));
  const some = !all && visibleIds.some((id) => sel.has(id));
  return {
    ids: [...sel],
    count: sel.size,
    has: (id: string) => sel.has(id),
    toggle: (id: string, on: boolean) => setSel((s) => (on ? new Set([...s, id]) : new Set([...s].filter((x) => x !== id)))),
    /** the header box: all on this page, or none */
    toggleAll: () => setSel(all ? new Set() : new Set(visibleIds)),
    state: (all ? true : some ? "indeterminate" : false) as boolean | "indeterminate",
    clear: () => setSel(new Set()),
  };
}
export type Selection = ReturnType<typeof useSelection>;
