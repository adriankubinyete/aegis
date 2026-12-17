import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PAGE_SIZE, paginate } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { navigate } from "../../router";

export const Table = ({ className, ...p }: React.ComponentProps<"table">) => (
  <div data-slot="table-wrap" className="w-full overflow-x-auto rounded-lg border">
    <table
      className={cn(
        "w-full border-collapse text-left text-sm",
        // row actions (the last cell with buttons) hug the right edge; the column shrinks to the buttons
        "[&_td:last-child:has(button:not([role=checkbox]),a[role=button])]:w-px [&_td:last-child:has(button:not([role=checkbox]),a[role=button])]:text-right [&_td:last-child:has(button:not([role=checkbox]),a[role=button])]:whitespace-nowrap [&_th:last-child:has(.sr-only)]:w-px",
        className,
      )}
      {...p}
    />
  </div>
);
export const TableHeader = (p: React.ComponentProps<"thead">) => (
  <thead className="border-b [&_tr]:transition-colors [&_tr]:duration-100 [&_tr:hover]:bg-surface-2" {...p} />
);
export const TableBody = (p: React.ComponentProps<"tbody">) => (
  <tbody
    className="[&_tr]:border-b [&_tr]:transition-colors [&_tr]:duration-100 [&_tr:last-child]:border-0 [&_tr:hover]:bg-surface-2"
    {...p}
  />
);
/** Clicks on these inside a clickable row keep their own meaning. */
const INTERACTIVE = "a, button, input, select, textarea, label, [role=checkbox], [role=combobox], [role=menuitem]";

/**
 * A table row. With `href` the whole row opens it: a plain click navigates in the console, Ctrl/Cmd or middle click
 * opens a new tab, Enter works from the keyboard. Buttons, links and fields inside the row still do their own thing.
 */
export function TableRow({ href, className, onClick, onKeyDown, onAuxClick, ...p }: React.ComponentProps<"tr"> & { href?: string }) {
  if (!href) return <tr className={className} onClick={onClick} onKeyDown={onKeyDown} onAuxClick={onAuxClick} {...p} />;
  const open = (newTab: boolean) => (newTab ? window.open(href, "_blank", "noopener") : navigate(href));
  return (
    <tr
      tabIndex={0}
      data-href={href}
      className={cn("cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", className)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || (e.target as Element).closest(INTERACTIVE)) return;
        open(e.ctrlKey || e.metaKey);
      }}
      onAuxClick={(e) => {
        onAuxClick?.(e);
        if (e.button === 1 && !(e.target as Element).closest(INTERACTIVE)) open(true);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.key === "Enter" && e.target === e.currentTarget) open(e.ctrlKey || e.metaKey);
      }}
      {...p}
    />
  );
}
export const TableHead = ({ className, ...p }: React.ComponentProps<"th">) => (
  <th className={cn("h-9 px-3 text-xs font-semibold text-foreground/85", className)} {...p} />
);
export const TableCell = ({ className, ...p }: React.ComponentProps<"td">) => (
  // h-10: every row as tall as one with a ⋯ button, so a row without it does not come out shorter
  <td className={cn("h-10 px-3 py-1.5 align-middle", className)} {...p} />
);
/**
 * Above a table: filters (children) on the left, the pager on the right. Paging controls live on top so that a
 * shorter last page never moves them out from under the mouse.
 */
/**
 * Search and filters, then `end` (e.g. the create button) right after them on the left; the pager alone on the
 * right. The button never moves: the search before it has a fixed width, and the pager arriving is on the other side.
 */
export const TableToolbar = ({
  className,
  children,
  pager,
  end,
  ...p
}: React.ComponentProps<"div"> & { pager?: React.ReactNode; end?: React.ReactNode }) => (
  <div className={cn("mb-3 flex flex-wrap items-center gap-2 [&>[data-slot=pager]]:contents", className)} {...p}>
    {children}
    {end}
    {pager}
  </div>
);

/**
 * Client-side paging of a loaded list, PAGE_SIZE (15) rows per page. A list that shrinks (a filter) goes back to the
 * first page; a list that grows ("Carregar mais") keeps the page the user is on.
 */
export function usePaged<T>(rows: readonly T[] | undefined, size = PAGE_SIZE) {
  const [page, setPage] = useState(0);
  const list = rows ?? [];
  const size0 = useRef(list.length);
  useEffect(() => {
    if (list.length < size0.current) setPage(0);
    size0.current = list.length;
  }, [list.length]);
  const p = paginate(list, page, size);
  const go = (n: number) => setPage(Math.min(Math.max(0, n), p.pages - 1));
  return { ...p, go, first: () => go(0), prev: () => go(p.page - 1), next: () => go(p.page + 1), last: () => go(p.pages - 1) };
}

/**
 * Counter + navigation. Inside a TableToolbar the counter goes to the far left and the navigation to the far right:
 * "31–45 de 170 membros" ........ «  ‹  [ 3 ]  de 12  ›  »   (the page number is typed: Enter or leaving the field)
 */
/** "1–15 de 42 membros": the range shown and the total. */
export function PagerCount({ paged, noun, className }: { paged: ReturnType<typeof usePaged<unknown>>; noun?: string; className?: string }) {
  return (
    <span className={cn("text-xs whitespace-nowrap text-muted-foreground tabular-nums", className)}>
      {paged.total === 0 ? "0" : `${paged.from}–${paged.to}`} de {paged.total}
      {noun ? ` ${noun}` : ""}
    </span>
  );
}

/** Page navigation; the counter sits at its left unless `countBelow` (then render <PagerCount> under the table). */
export function Pager({ paged, noun, countBelow }: { paged: ReturnType<typeof usePaged<unknown>>; noun?: string; countBelow?: boolean }) {
  const atStart = paged.page === 0;
  const atEnd = paged.page >= paged.pages - 1;
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    if (Number.isFinite(n)) paged.go(n - 1);
    setDraft(null);
  };
  const seg =
    "inline-grid h-7 w-7 place-items-center text-muted-foreground hover:bg-hover hover:text-hover-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:relative focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5";
  return (
    <div data-slot="pager" className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
      {!countBelow && <PagerCount paged={paged} noun={noun} className="-order-1 mr-1" />}
      <nav aria-label="Paginação" className="ml-auto flex items-stretch divide-x overflow-hidden rounded-md border">
        <button type="button" className={seg} aria-label="Primeira página" onClick={paged.first} disabled={atStart}>
          <ChevronsLeftIcon />
        </button>
        <button type="button" className={seg} aria-label="Página anterior" onClick={paged.prev} disabled={atStart}>
          <ChevronLeftIcon />
        </button>
        <input
          aria-label="Página"
          inputMode="numeric"
          maxLength={6}
          value={draft ?? String(paged.page + 1)}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setDraft(null);
          }}
          disabled={paged.pages <= 1}
          className="h-7 w-10 bg-transparent text-center text-foreground outline-none focus:bg-surface-2 disabled:opacity-60"
        />
        <span className="flex items-center px-2.5 whitespace-nowrap">de {paged.pages}</span>
        <button type="button" className={seg} aria-label="Próxima página" onClick={paged.next} disabled={atEnd}>
          <ChevronRightIcon />
        </button>
        <button type="button" className={seg} aria-label="Última página" onClick={paged.last} disabled={atEnd}>
          <ChevronsRightIcon />
        </button>
      </nav>
    </div>
  );
}
