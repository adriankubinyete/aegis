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
/** Above a table: search and filters on the left; `end` (its buttons, the create one last) on the right. */
export const TableToolbar = ({ className, children, end, ...p }: React.ComponentProps<"div"> & { end?: React.ReactNode }) => (
  <div className={cn("mb-3 flex flex-wrap items-center gap-2", className)} {...p}>
    {children}
    {end && <div className="ml-auto flex flex-wrap items-center gap-2">{end}</div>}
  </div>
);

/**
 * Client-side paging of a loaded list, PAGE_SIZE rows per page. A list that shrinks (a filter) goes back to the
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
  return { ...p, go };
}

const ONE: Record<string, string> = {
  organizações: "organização",
  aplicativos: "aplicativo",
  usuários: "usuário",
  membros: "membro",
  convites: "convite",
  eventos: "evento",
  papéis: "papel",
  permissões: "permissão",
};

/** Under a table: the range shown on the left ("21–40 de 170 membros"), the navigation on the right. */
function PagerRow({
  from,
  to,
  total,
  noun,
  children,
  busy,
}: {
  from: number;
  to: number;
  total: number;
  noun: string;
  children: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <div data-slot="pager" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
      <span className="whitespace-nowrap" aria-live="polite">
        {from}–{to} de {total} {total === 1 ? (ONE[noun] ?? noun) : noun}
      </span>
      <nav
        aria-label="Paginação"
        aria-busy={busy}
        className="ml-auto flex items-stretch divide-x overflow-hidden rounded-md border transition-opacity aria-busy:opacity-60"
      >
        {children}
      </nav>
    </div>
  );
}

const PagerButton = ({ label, ...p }: React.ComponentProps<"button"> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    className="inline-grid h-7 w-7 place-items-center text-muted-foreground hover:bg-hover hover:text-hover-foreground focus-visible:relative focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 max-sm:size-10 [&_svg]:size-3.5"
    {...p}
  />
);

type Paged = {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number | undefined;
  go: (page: number) => void;
  /** a page is on its way */
  turning?: boolean;
};

/** «  ‹  3 / 12  ›  »: the page number is typed (Enter or leaving the field). Nothing for an empty list. */
export function Pager({ paged, noun }: { paged: Paged; noun: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const { page, pages, go } = paged;
  const atStart = page === 0;
  const atEnd = page >= pages - 1;
  const shown = draft ?? String(page + 1);
  const commit = () => {
    const n = Number.parseInt(draft ?? "", 10);
    if (Number.isFinite(n)) go(n - 1);
    setDraft(null);
  };
  if (!paged.total) return null;
  return (
    <PagerRow from={paged.from} to={paged.to} total={paged.total} noun={noun} busy={paged.turning}>
      <PagerButton label="Primeira página" onClick={() => go(0)} disabled={atStart}>
        <ChevronsLeftIcon />
      </PagerButton>
      <PagerButton label="Página anterior" onClick={() => go(page - 1)} disabled={atStart}>
        <ChevronLeftIcon />
      </PagerButton>
      {/* the whole cell is the label: a click anywhere on "1 / 4" edits the number */}
      <label
        className={cn(
          "flex items-center gap-1.5 px-3 whitespace-nowrap text-foreground focus-within:bg-surface-2 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring",
          pages > 1 && "cursor-pointer hover:bg-hover hover:text-hover-foreground",
        )}
      >
        <input
          aria-label={`Página, de 1 a ${pages}`}
          inputMode="numeric"
          maxLength={6}
          value={shown}
          style={{ width: `${Math.max(1, shown.length)}ch` }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setDraft(null);
          }}
          disabled={pages <= 1}
          className="cursor-[inherit] bg-transparent text-right text-inherit outline-none"
        />
        <span aria-hidden className="opacity-50">
          /
        </span>
        {pages}
      </label>
      <PagerButton label="Próxima página" onClick={() => go(page + 1)} disabled={atEnd}>
        <ChevronRightIcon />
      </PagerButton>
      <PagerButton label="Última página" onClick={() => go(pages - 1)} disabled={atEnd}>
        <ChevronsRightIcon />
      </PagerButton>
    </PagerRow>
  );
}
