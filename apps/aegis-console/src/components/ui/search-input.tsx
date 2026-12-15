import { SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Empty as EmptyBox, EmptyHeader, EmptyMedia, EmptyTitle } from "./empty";
import { fieldClass } from "./input";

/** The table, or "Nenhum resultado" when the search filtered everything out. */
export function IfResults({ list, q, children }: { list: unknown[] | undefined; q: string; children: React.ReactNode }) {
  if (list && list.length === 0)
    return (
      <EmptyBox className="border py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchXIcon />
          </EmptyMedia>
          <EmptyTitle className="text-sm font-medium">Nenhum resultado para “{q}”.</EmptyTitle>
        </EmptyHeader>
      </EmptyBox>
    );
  return <>{children}</>;
}

/** Most characters of a table search (client-side filter). */
export const SEARCH_MAX = 100;

/**
 * Table search box: magnifier, an × to clear, Esc clears too. With `shortcut` (pages with ONE search), "/" anywhere
 * on the page focuses it, unless the user is typing in a field or a dialog is open.
 */
export function SearchInput({
  value,
  onChange,
  placeholder = "Buscar...",
  label = "Buscar na tabela",
  shortcut,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  shortcut?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);
  return (
    <div className={cn("relative w-72 max-w-full min-w-0 shrink", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        maxLength={SEARCH_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange("")}
        className={cn(fieldClass, "h-8 pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden")}
      />
      {shortcut && !value && (
        <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border px-1.5 font-mono text-[11px] text-muted-foreground">
          /
        </kbd>
      )}
      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => onChange("")}
          className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground"
        >
          <XIcon className="size-3.5" />
        </button>
      )}
    </div>
  );
}
