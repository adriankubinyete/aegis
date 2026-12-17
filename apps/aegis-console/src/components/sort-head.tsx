import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import { useState } from "react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortState<F extends string> = { sort: F; dir: "asc" | "desc" };

/**
 * The order of a server-sorted list. A click on another column sorts by it (text A to Z, dates newest first); a click
 * on the same column flips the direction.
 */
export function useSort<F extends string>(initial: SortState<F>, dateFields: readonly F[] = []) {
  const [s, set] = useState(initial);
  const toggle = (field: F) =>
    set((cur) =>
      cur.sort === field
        ? { sort: field, dir: cur.dir === "asc" ? "desc" : "asc" }
        : { sort: field, dir: dateFields.includes(field) ? "desc" : "asc" },
    );
  return { ...s, toggle };
}

/** A column header that sorts: the arrow shows the current order; the others show a faint double arrow on hover. */
export function SortHead<F extends string>({
  field,
  children,
  sort,
  className,
}: {
  field: F;
  children: React.ReactNode;
  sort: SortState<F> & { toggle: (f: F) => void };
  className?: string;
}) {
  const on = sort.sort === field;
  const Icon = !on ? ArrowUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <TableHead className={className} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => sort.toggle(field)}
        className="group -mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground"
      >
        {children}
        <Icon className={cn("size-3", on ? "opacity-100" : "opacity-0 transition-opacity group-hover:opacity-50")} />
      </button>
    </TableHead>
  );
}
