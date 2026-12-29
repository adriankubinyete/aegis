import { RefreshCwIcon, ScrollTextIcon, SearchXIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CodeBlock, CopyChip, CopyField } from "@/components/copy-button";
import { ResizeHandle } from "@/components/resize-handle";
import { SortButton, useSort } from "@/components/sort-head";
import type { Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorOf, errorQuery, fromFile, sameLine } from "@/lib/log-related";
import { type LogField, sortLogs } from "@/lib/log-sort";
import { loadWidth, saveWidth } from "@/lib/panel-width";
import { useDebounced } from "@/lib/search";
import { useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { Empty, ErrorBanner, isForbidden, Loading, NoAccess, PageHeader, useLoad } from "../ui";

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
/** the URL is untrusted: only a level of the list */
const levelFrom = (raw: string): Level => LEVELS.find((l) => l.value === raw)?.value ?? "info";
const PAGE = 100;
// the search box takes up to 100 characters, as the API (a request id has 36)
const Q_MAX = 100;
const STATUS = ["2xx", "3xx", "4xx", "5xx"] as const;
type Status = (typeof STATUS)[number];
const COLUMNS: { field: LogField; label: string }[] = [
  { field: "time", label: "Quando" },
  { field: "reqId", label: "Pedido" },
  { field: "status", label: "Status" },
  { field: "ns", label: "Origem" },
  { field: "text", label: "Mensagem" },
  { field: "durationMs", label: "Duração" },
];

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
function useLogs(level: Level, q: string, status?: Status) {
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
        client.GET("/admin/logs", { params: { query: { level, q: q || undefined, status, cursor: after ?? undefined, limit: PAGE } } }),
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
    [level, q, status],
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

/** every line of the request `r` belongs to, oldest first, whatever the level the list shows */
async function linesOf(r: Log): Promise<Log[]> {
  if (typeof r.reqId !== "string") return [];
  const found: Log[] = [];
  let cursor = fromFile(r);
  // ponytail: 4 reads (20 MB) from the line's file on; a request cut by a bigger file shows what was found
  for (let i = 0; i < 4; i++) {
    const p = await unwrap(client.GET("/admin/logs", { params: { query: { level: "trace", reqId: r.reqId, cursor, limit: 50 } } }));
    found.push(...p.items);
    if (!p.nextCursor || p.items.length >= 50) break;
    cursor = p.nextCursor;
    if (found.length > 0 && !cursor.startsWith(`${String(r.logFile)}:`)) break; // past its file
  }
  return found.reverse();
}

/** The lines near the open one: its request, then the other times the same error happened (newest first). */
function useRelated(r: Log) {
  const request = useLoad(async () => ({ r, items: await linesOf(r) }), [r]);
  // an answer about the line that was open before is not about this one
  const lines = request.data?.r === r ? (request.data?.items ?? []) : [];
  const err = errorOf(r, lines);
  const q = errorQuery(err?.message);
  const same = useLoad(
    async () =>
      q
        ? { q, items: (await unwrap(client.GET("/admin/logs", { params: { query: { level: "error", q, limit: 20 } } }))).items }
        : undefined,
    [q],
  );
  const others = same.data && same.data.q === q ? same.data.items.filter((x) => x.reqId !== r.reqId || (!x.reqId && !sameLine(x, r))) : [];
  return { lines, err, q, others, failed: request.error ?? same.error };
}

/** A short list of lines inside the sheet; a click opens the line in the same sheet. */
function LineList({
  title,
  rows,
  current,
  onOpen,
  action,
}: {
  title: string;
  rows: Log[];
  current: Log;
  onOpen: (r: Log) => void;
  action?: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-lg border">
      <div className="flex min-h-9 items-center justify-between bg-surface-2 px-3 text-xs text-muted-foreground">
        {title}
        {action}
      </div>
      {rows.map((x, i) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id
          key={i}
          type="button"
          data-slot="pick"
          aria-current={sameLine(x, current)}
          onClick={() => onOpen(x)}
          className={cn(
            "grid w-full grid-cols-[8.5rem_3.5rem_minmax(0,1fr)] items-center gap-3 border-t px-3 py-1.5 text-left font-mono text-xs hover:bg-hover hover:text-hover-foreground focus-visible:bg-hover focus-visible:text-hover-foreground focus-visible:outline-none",
            sameLine(x, current) && "bg-selected text-selected-foreground",
          )}
        >
          <span className="text-muted-foreground tabular-nums">{time(x.time)}</span>
          <StatusCell r={x} />
          <span className="truncate">{say(x)}</span>
        </button>
      ))}
    </section>
  );
}

/** Around the open line: the rest of its request, the error (its own or its request's), the same error at other times. */
function Related({ r, onOpen, onSearch }: { r: Log; onOpen: (r: Log) => void; onSearch: (q: string) => void }) {
  const { lines, err, q, others, failed } = useRelated(r);
  return (
    <>
      {lines.length > 1 && <LineList title="Neste pedido" rows={lines} current={r} onOpen={onOpen} />}
      {err && (
        <CodeBlock
          danger
          fold="open"
          title={r.err ? "Erro" : "Erro deste pedido"}
          code={text(err.stack ?? `${text(err.type ?? "Error")}: ${text(err.message ?? "")}`)}
          done="Erro copiado."
        />
      )}
      {others.length > 0 && q && (
        <LineList
          title="Mesmo erro, outras vezes"
          rows={others.slice(0, 5)}
          current={r}
          onOpen={onOpen}
          action={
            <Button size="sm" variant="ghost" className="-mr-2 h-7" onClick={() => onSearch(q)}>
              Ver na lista
            </Button>
          }
        />
      )}
      {failed !== undefined && <p className="text-xs text-muted-foreground">Não foi possível buscar as linhas relacionadas.</p>}
    </>
  );
}

/** The line in full, beside the list: the request, the message, the error with its stack, the other fields, the JSON. */
function Details({
  r,
  onOpen,
  onClose,
  onSearch,
}: {
  r: Log | null;
  onOpen: (r: Log) => void;
  onClose: () => void;
  onSearch: (q: string) => void;
}) {
  const [width, setWidth] = useState(loadWidth);
  const lv = r ? levelOf(r) : null;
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
              <Related r={r} onOpen={onOpen} onSearch={onSearch} />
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

/** The column names; a click orders the loaded lines. */
function Columns({ sort }: { sort: ReturnType<typeof useSort<LogField>> }) {
  return (
    <div className="grid grid-cols-[8.5rem_5.5rem_3.5rem_6rem_minmax(0,1fr)_4.5rem] gap-3 border-b bg-surface-2/50 px-4 py-2 text-xs font-medium text-muted-foreground">
      {COLUMNS.map((c) => (
        <SortButton
          key={c.field}
          field={c.field}
          sort={sort}
          className={c.field === "durationMs" ? "flex-row-reverse justify-self-end" : "justify-self-start"}
        >
          {c.label}
          {sort.sort === c.field && <span className="sr-only">{sort.dir === "asc" ? "(ordem crescente)" : "(ordem decrescente)"}</span>}
        </SortButton>
      ))}
    </div>
  );
}

/** The class of the HTTP status; a second click takes the filter off. */
function StatusFilter({ value, onChange }: { value?: Status; onChange: (s: string) => void }) {
  return (
    <nav aria-label="Status" className="grid grid-cols-4 gap-0.5">
      <h2 className="col-span-4 mb-1 px-2 text-xs font-medium text-muted-foreground">Status</h2>
      {STATUS.map((s) => (
        <button
          key={s}
          type="button"
          data-slot="pick"
          aria-pressed={value === s}
          onClick={() => onChange(value === s ? "" : s)}
          className={cn(
            "flex h-7 items-center justify-center rounded-md font-mono text-xs text-muted-foreground hover:bg-hover hover:text-hover-foreground",
            value === s && "bg-selected font-medium text-selected-foreground",
          )}
        >
          {s}
        </button>
      ))}
    </nav>
  );
}

/** The areas (`ns`) of the lines loaded so far. */
function Areas({ areas, value, onChange }: { areas: string[]; value: string | null; onChange: (a: string | null) => void }) {
  if (areas.length === 0) return null;
  return (
    <nav aria-label="Origem" className="grid gap-0.5">
      <h2 className="mb-1 px-2 text-xs font-medium text-muted-foreground">Origem</h2>
      {[null, ...areas].map((a) => (
        <button
          key={a ?? "all"}
          type="button"
          data-slot="pick"
          aria-pressed={value === a}
          onClick={() => onChange(a)}
          className={cn(
            "flex h-7 items-center rounded-md px-2 text-left font-mono text-xs text-muted-foreground hover:bg-hover hover:text-hover-foreground",
            value === a && "bg-selected font-medium text-selected-foreground",
          )}
        >
          {a ?? "todas"}
        </button>
      ))}
    </nav>
  );
}

/** The IdP's own log lines (the file in LOG_DIR), newest first: to follow a request or an error from the console. */
export default function Logs() {
  const [rawLevel, setLevel] = useUrlState("nivel", "info");
  const level = levelFrom(rawLevel);
  const [q, setQ] = useUrlState("q", "", Q_MAX);
  const [rawStatus, setStatus] = useUrlState("status");
  const status = STATUS.find((s) => s === rawStatus);
  const logs = useLogs(level, useDebounced(q.trim(), 300), status);
  const sort = useSort<LogField>({ sort: "time", dir: "desc" }, ["time", "status", "durationMs"]);
  const [open, setOpen] = useState<Log | null>(null);
  // the areas of the lines loaded so far: a filter on what is on screen
  const [ns, setNs] = useState<string | null>(null);
  const areas = [...new Set(logs.items.map((r) => (typeof r.ns === "string" ? r.ns : "")).filter(Boolean))].sort();
  const shown = sortLogs(ns ? logs.items.filter((r) => r.ns === ns) : logs.items, sort, say);
  const byTime = sort.sort === "time" && sort.dir === "desc";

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
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Rota, texto ou ID"
            label="Buscar por rota, mensagem ou ID do pedido"
            className="w-full"
          />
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
          <StatusFilter value={status} onChange={setStatus} />
          <Areas areas={areas} value={ns} onChange={setNs} />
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
              <Columns sort={sort} />
              {shown.map((r, i) => (
                <Line
                  // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id; the list only grows at the end
                  key={i}
                  r={r}
                  active={open !== null && sameLine(open, r)}
                  first={!reqOf(r) || reqOf(shown[i - 1]) !== reqOf(r)}
                  last={!reqOf(r) || reqOf(shown[i + 1]) !== reqOf(r)}
                  onOpen={() => setOpen(r)}
                />
              ))}
              {logs.cursor && (
                <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-3 text-sm text-muted-foreground">
                  {!byTime && shown.length > 0 && <span>A ordem vale para as {logs.items.length} linhas carregadas.</span>}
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
      <Details
        r={open}
        onOpen={setOpen}
        onClose={() => setOpen(null)}
        onSearch={(text) => {
          setQ(text);
          setLevel("error");
          setStatus("");
          setNs(null);
          setOpen(null);
        }}
      />
    </div>
  );
}
