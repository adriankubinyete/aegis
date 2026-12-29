import { RefreshCwIcon, ScrollTextIcon, SearchXIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CodeBlock, CopyChip, CopyField } from "@/components/copy-button";
import { ResizeHandle } from "@/components/resize-handle";
import type { Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { loadWidth, saveWidth } from "@/lib/panel-width";
import { useDebounced } from "@/lib/search";
import { useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { Empty, ErrorBanner, isForbidden, Loading, NoAccess, PageHeader } from "../ui";

type Log = Res<"/admin/logs", "get">["items"][number];
type Level = "trace" | "debug" | "info" | "warn" | "error" | "fatal";
const LEVELS: { value: Level; label: string; dot: string }[] = [
  { value: "debug", label: "Debug e acima", dot: "bg-muted-foreground" },
  { value: "info", label: "Info e acima", dot: "bg-link" },
  { value: "warn", label: "Avisos e erros", dot: "bg-warn" },
  { value: "error", label: "Só erros", dot: "bg-danger-solid" },
];
// per level: its name, the badge tone and the stripe at the row's left edge
const NAME: Record<number, { name: string; tone: Tone; bar: string }> = {
  10: { name: "trace", tone: "neutral", bar: "bg-transparent" },
  20: { name: "debug", tone: "neutral", bar: "bg-transparent" },
  30: { name: "info", tone: "info", bar: "bg-transparent" },
  40: { name: "warn", tone: "warning", bar: "bg-warn" },
  50: { name: "error", tone: "error", bar: "bg-danger-solid" },
  60: { name: "fatal", tone: "error", bar: "bg-danger-solid" },
};
const levelOf = (r: Log) => NAME[r.level as number] ?? { name: String(r.level), tone: "neutral" as Tone, bar: "bg-transparent" };
const isAccess = (r: Log) => r.msg === "request" && typeof r.method === "string";
const statusTone = (s: unknown) =>
  typeof s !== "number" ? "text-muted-foreground" : s >= 500 ? "text-destructive" : s >= 400 ? "text-warn" : "text-ok";
const statusLevel = (s: unknown): Tone => (typeof s !== "number" ? "neutral" : s >= 500 ? "error" : s >= 400 ? "warning" : "success");
// the chips at the top of the open line, as in the error details dialog
const CHIP = "rounded-md px-2.5 py-1.5 font-mono text-xs";
const CHIP_TONE: Partial<Record<Tone, string>> = {
  neutral: "bg-foreground/6",
  info: "bg-foreground/6",
  success: "bg-ok-bg text-ok",
  warning: "bg-warn-bg text-warn",
  error: "bg-destructive-bg text-destructive",
};
const PAGE = 100;
// the search box takes up to 100 characters, as the API (a request id has 36)
const REQ_MAX = 100;

const time = (t: unknown) =>
  typeof t === "number"
    ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "";
/** what the line says: the access line as "GET /route", any other by its message */
const say = (r: Log) => (isAccess(r) ? `${r.method} ${String(r.route)}` : String(r.msg ?? ""));
// shown in their own place in the sheet; everything else goes in "Campos"
const SHOWN = new Set([
  "level",
  "time",
  "msg",
  "reqId",
  "ns",
  "err",
  "method",
  "route",
  "status",
  "durationMs",
  "pid",
  "hostname",
  "logFile",
]);

/** One page after the other, newest first. Zero lines with a cursor means "the scan stopped there", not "nothing". */
function useLogs(level: Level, reqId: string) {
  const [items, setItems] = useState<Log[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [available, setAvailable] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<unknown>();
  const run = useRef(0);
  const load = useCallback(
    (after: string | null) => {
      const mine = ++run.current;
      setBusy(true);
      setError(undefined);
      unwrap(
        client.GET("/admin/logs", { params: { query: { level, reqId: reqId || undefined, cursor: after ?? undefined, limit: PAGE } } }),
      )
        .then((p) => {
          if (mine !== run.current) return;
          setItems((xs) => (after ? [...xs, ...p.items] : p.items));
          setCursor(p.nextCursor);
          setAvailable(p.available);
        })
        .catch((e) => mine === run.current && setError(e))
        .finally(() => mine === run.current && setBusy(false));
    },
    [level, reqId],
  );
  useEffect(() => load(null), [load]);
  return { items, cursor, available, busy, error, reload: () => load(null), more: () => cursor && load(cursor) };
}

/** a label and a value in the sheet */
function Field({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

/** The line in full, beside the list: the request, the message, the error with its stack, the other fields, the JSON. */
function Details({ r, onClose }: { r: Log | null; onClose: () => void }) {
  const [width, setWidth] = useState(loadWidth);
  const lv = r ? levelOf(r) : null;
  const err = r?.err as { type?: string; message?: string; stack?: string } | undefined;
  const rest = r ? Object.entries(r).filter(([k]) => !SHOWN.has(k)) : [];
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        style={{ "--panel": `${width}px` } as React.CSSProperties}
        className="w-full gap-0 p-0 sm:w-[min(var(--panel),85vw)] sm:max-w-none"
      >
        {r && lv && (
          <>
            <SheetHeader className="border-b">
              <div className="flex items-start gap-2.5 pr-8">
                <span className={cn(CHIP, CHIP_TONE[lv.tone], "shrink-0")}>
                  {typeof r.ns === "string" ? `${lv.name} // ${r.ns}` : lv.name}
                </span>
                <SheetTitle className="min-w-0 py-1 font-mono text-sm leading-5 wrap-anywhere">{say(r)}</SheetTitle>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                {time(r.time)}
                {typeof r.logFile === "string" && (
                  <CopyField value={r.logFile} done="Nome do arquivo copiado." label="Copiar o nome do arquivo de log" />
                )}
              </div>
              <SheetDescription className="sr-only">A linha de log inteira</SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {(isAccess(r) || typeof r.reqId === "string") && (
                <div className="flex flex-wrap items-center gap-2">
                  {isAccess(r) && (
                    <span className={cn(CHIP, CHIP_TONE[statusLevel(r.status)])}>
                      {String(r.status)} {"//"} {String(r.durationMs)}ms
                    </span>
                  )}
                  {typeof r.reqId === "string" && <CopyChip value={r.reqId} done="ID do pedido copiado." label="Copiar o ID do pedido" />}
                </div>
              )}
              {rest.length > 0 && (
                <dl className="divide-y">
                  {rest.map(([k, v]) => (
                    <Field key={k} k={k}>
                      <span className="font-mono text-xs">{text(v)}</span>
                    </Field>
                  ))}
                </dl>
              )}
              {err && (
                <CodeBlock
                  danger
                  fold="open"
                  title="Erro"
                  code={err.stack ?? `${err.type ?? "Error"}: ${err.message ?? ""}`}
                  done="Erro copiado."
                />
              )}
              <CodeBlock fold="closed" title="Metadados" code={JSON.stringify(r, null, 2)} done="Metadados copiados." />
            </div>
            {/* last, so the panel does not open with the focus on it */}
            <ResizeHandle width={width} onWidth={setWidth} onDone={saveWidth} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

const reqOf = (r?: Log) => (r && typeof r.reqId === "string" ? r.reqId : null);

/** the request id on the group's first line; a rail joins the lines of one request */
function ReqCell({ req, first, last }: { req: string | null; first: boolean; last: boolean }) {
  const grouped = !(first && last);
  const rail = first ? "top-1/2 -bottom-1.5" : last ? "-top-1.5 bottom-1/2" : "-top-1.5 -bottom-1.5";
  return (
    <span className="relative h-full self-stretch text-muted-foreground">
      {grouped && <span aria-hidden className={cn("absolute left-1 w-px bg-border", rail)} />}
      <span className={cn("relative flex h-full items-center", grouped && "pl-3")}>{first && req ? req.slice(0, 8) : ""}</span>
    </span>
  );
}

/** the HTTP status of an access line, colored; the level of any other */
function StatusCell({ r }: { r: Log }) {
  if (isAccess(r)) return <span className={cn("font-medium", statusTone(r.status))}>{String(r.status)}</span>;
  const lv = levelOf(r);
  const tone = lv.tone === "error" ? "text-destructive" : lv.tone === "warning" ? "text-warn" : "text-muted-foreground";
  return <span className={tone}>{lv.name}</span>;
}

/**
 * One line of the list: a stripe in the level's color, the time, the request, the status (or level), what happened,
 * the duration. Lines of the same request in a row form a group: no rule between them, the request id once, a rail.
 */
function Line({ r, active, first, last, onOpen }: { r: Log; active: boolean; first: boolean; last: boolean; onOpen: () => void }) {
  const lv = levelOf(r);
  const grouped = !(first && last);
  return (
    <button
      type="button"
      data-slot="pick"
      aria-current={active}
      onClick={onOpen}
      className={cn(
        "relative grid w-full grid-cols-[8.5rem_5.5rem_3.5rem_6rem_minmax(0,1fr)_4.5rem] items-center gap-3 px-4 py-1.5 text-left font-mono text-xs hover:bg-hover hover:text-hover-foreground focus-visible:bg-hover focus-visible:text-hover-foreground focus-visible:outline-none",
        last ? "border-b" : "border-b border-transparent",
        grouped && "bg-foreground/[0.02]",
        active && "bg-selected text-selected-foreground",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-0.5", lv.bar)} aria-hidden />
      <span className="text-muted-foreground tabular-nums">{time(r.time)}</span>
      <ReqCell req={reqOf(r)} first={first} last={last} />
      <StatusCell r={r} />
      <span className="truncate text-muted-foreground">{typeof r.ns === "string" ? r.ns : ""}</span>
      <span className="truncate">{say(r)}</span>
      <span className="text-right text-muted-foreground tabular-nums">{isAccess(r) ? `${String(r.durationMs)}ms` : ""}</span>
    </button>
  );
}

/** The IdP's own log lines (the file in LOG_DIR), newest first: to follow a request or an error from the console. */
export default function Logs() {
  const [rawLevel, setLevel] = useUrlState("nivel", "info");
  // the URL is untrusted: only a level of the list
  const level = (LEVELS.some((l) => l.value === rawLevel) ? rawLevel : "info") as Level;
  const [req, setReq] = useUrlState("pedido", "", REQ_MAX);
  const reqId = useDebounced(req.trim(), 300);
  const logs = useLogs(level, reqId);
  const [open, setOpen] = useState<Log | null>(null);
  // the areas of the lines loaded so far: a filter on what is on screen
  const [ns, setNs] = useState<string | null>(null);
  const areas = [...new Set(logs.items.map((r) => (typeof r.ns === "string" ? r.ns : "")).filter(Boolean))].sort();
  const shown = ns ? logs.items.filter((r) => r.ns === ns) : logs.items;

  if (isForbidden(logs.error)) return <NoAccess what="os logs" />;
  return (
    <div className="grid gap-5">
      <PageHeader
        title="Logs"
        description="As linhas de log desta instância do IdP, da mais recente à mais antiga; senhas, tokens e cookies saem ocultos."
      >
        <Button size="sm" variant="outline" disabled={logs.busy} onClick={logs.reload}>
          <RefreshCwIcon className={cn(logs.busy && "animate-spin")} />
          Atualizar
        </Button>
      </PageHeader>
      <div className="grid items-start gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="grid gap-5 md:sticky md:top-4">
          <SearchInput value={req} onChange={setReq} placeholder="ID do pedido..." label="Filtrar pelo ID do pedido" className="w-full" />
          <nav aria-label="Nível" className="grid gap-0.5">
            <h2 className="mb-1 px-2 text-xs font-medium text-muted-foreground">Nível</h2>
            {LEVELS.map((l) => (
              <button
                key={l.value}
                type="button"
                data-slot="pick"
                aria-pressed={level === l.value}
                onClick={() => setLevel(l.value)}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-sm text-muted-foreground hover:bg-hover hover:text-hover-foreground",
                  level === l.value && "bg-selected font-medium text-selected-foreground",
                )}
              >
                {/* selected, the dot takes the text's color: its own may be the block's */}
                <span className={cn("size-2 shrink-0 rounded-full", level === l.value ? "bg-current" : l.dot)} aria-hidden />
                {l.label}
              </button>
            ))}
          </nav>
          {areas.length > 0 && (
            <nav aria-label="Origem" className="grid gap-0.5">
              <h2 className="mb-1 px-2 text-xs font-medium text-muted-foreground">Origem</h2>
              {[null, ...areas].map((a) => (
                <button
                  key={a ?? "all"}
                  type="button"
                  data-slot="pick"
                  aria-pressed={ns === a}
                  onClick={() => setNs(a)}
                  className={cn(
                    "flex h-7 items-center rounded-md px-2 text-left font-mono text-xs text-muted-foreground hover:bg-hover hover:text-hover-foreground",
                    ns === a && "bg-selected font-medium text-selected-foreground",
                  )}
                >
                  {a ?? "todas"}
                </button>
              ))}
            </nav>
          )}
        </aside>
        <section className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <ErrorBanner error={logs.error} onRetry={logs.reload} />
          {logs.busy && logs.items.length === 0 ? (
            <Loading what="logs" />
          ) : !logs.available ? (
            <Empty icon={<ScrollTextIcon />} hint="Ligue LOG_FILE e confira se LOG_DIR pode ser lido." bare>
              Esta instância não grava logs em arquivo.
            </Empty>
          ) : shown.length === 0 && !logs.cursor ? (
            <Empty icon={<SearchXIcon />} hint="Baixe o nível ou limpe os filtros." bare>
              Nenhuma linha com esses filtros.
            </Empty>
          ) : (
            <>
              <div className="grid grid-cols-[8.5rem_5.5rem_3.5rem_6rem_minmax(0,1fr)_4.5rem] gap-3 border-b bg-surface-2/50 px-4 py-2 text-xs font-medium text-muted-foreground">
                <span>Quando</span>
                <span>Pedido</span>
                <span>Status</span>
                <span>Origem</span>
                <span>Mensagem</span>
                <span className="text-right">Duração</span>
              </div>
              {shown.map((r, i) => (
                <Line
                  // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id; the list only grows at the end
                  key={i}
                  r={r}
                  active={open === r}
                  first={!reqOf(r) || reqOf(shown[i - 1]) !== reqOf(r)}
                  last={!reqOf(r) || reqOf(shown[i + 1]) !== reqOf(r)}
                  onOpen={() => setOpen(r)}
                />
              ))}
              {logs.cursor && (
                <div className="flex items-center justify-center gap-3 px-4 py-3 text-sm text-muted-foreground">
                  {shown.length === 0 && <span>Nada nos trechos mais recentes.</span>}
                  <Button size="sm" variant="ghost" disabled={logs.busy} onClick={logs.more}>
                    Buscar mais antigos
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      <Details r={open} onClose={() => setOpen(null)} />
    </div>
  );
}
