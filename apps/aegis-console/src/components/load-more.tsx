import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * The end of a paged list: "12 de 340" and, while there is more, loads the next page by itself when it scrolls into
 * view (a button too, for the keyboard and when the observer is not there).
 */
export function LoadMore({
  shown,
  total,
  noun,
  hasMore,
  busy,
  onMore,
}: {
  shown: number;
  total: number | undefined;
  noun: string;
  hasMore: boolean;
  busy: boolean;
  onMore: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && onMore(), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, onMore]);
  if (total === undefined || total === 0) return null;
  return (
    <div ref={ref} className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground tabular-nums">
      <span>
        {shown} de {total} {noun}
      </span>
      {hasMore && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={onMore}>
          {busy ? "Carregando…" : "Carregar mais"}
        </Button>
      )}
    </div>
  );
}

/** "50 de 407 usuários": what is loaded and how many there are, at the top right of a paged list. */
export function ListCount({ shown, total, noun }: { shown: number; total: number | undefined; noun: string }) {
  if (total === undefined) return null;
  return (
    <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      {total === shown ? total : `${shown} de ${total}`} {noun}
    </span>
  );
}
