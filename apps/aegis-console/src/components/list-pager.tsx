// A list read whole, shown a page at a time: "1 a 8 de 48" and the arrows, as the last row of a card.
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** the page of `items` to show, and the row with the arrows (null when everything fits on one page) */
export function usePage<T>(items: T[], per: number) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / per));
  const at = Math.min(page, pages - 1); // a search or a removal can shrink the list under the current page
  const shown = items.slice(at * per, at * per + per);
  const pager =
    pages > 1 ? (
      <li className="settings-row flex items-center justify-between gap-2 px-4 py-1.5 text-[13px] text-muted-foreground">
        <span className="tabular-nums">{`${at * per + 1} a ${at * per + shown.length} de ${items.length}`}</span>
        <span className="flex gap-1">
          <Button size="icon" variant="ghost" aria-label="Página anterior" disabled={at === 0} onClick={() => setPage(at - 1)}>
            <ChevronLeftIcon />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Próxima página" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>
            <ChevronRightIcon />
          </Button>
        </span>
      </li>
    ) : null;
  return { shown, pager, reset: () => setPage(0) };
}
