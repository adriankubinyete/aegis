import { RefreshCwIcon, ScrollTextIcon, SearchXIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CopyField } from "@/components/copy-button";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { useDebounced } from "@/lib/search";
import { useUrlState } from "@/lib/url-state";
import { client, type Res, unwrap } from "../api";
import { Empty, ErrorBanner, isForbidden, Loading, NoAccess, PageHeader } from "../ui";

type Log = Res<"/admin/logs", "get">["items"][number];
type Level = "trace" | "debug" | "info" | "warn" | "error" | "fatal";
const LEVELS: { value: Level; label: string }[] = [
  { value: "debug", label: "Debug e acima" },
  { value: "info", label: "Info e acima" },
  { value: "warn", label: "Avisos e erros" },
  { value: "error", label: "Só erros" },
];
const NAME: Record<number, { name: string; tone: Tone }> = {
  10: { name: "trace", tone: "neutral" },
  20: { name: "debug", tone: "neutral" },
  30: { name: "info", tone: "info" },
  40: { name: "warn", tone: "warning" },
  50: { name: "error", tone: "error" },
  60: { name: "fatal", tone: "error" },
};
const PAGE = 100;
// the search box takes up to 100 characters, as the API (a request id has 36)
const REQ_MAX = 100;

const time = (t: unknown) =>
  typeof t === "number"
    ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "";
/** what the line says: the access line as "GET /route 200 12ms", any other by its message */
const say = (r: Log) =>
  r.msg === "request" && typeof r.method === "string"
    ? `${r.method} ${String(r.route)} ${String(r.status)} ${String(r.durationMs)}ms`
    : String(r.msg ?? "");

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

function Details({ r, onClose }: { r: Log; onClose: () => void }) {
  const lv = NAME[r.level as number];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={say(r)} description={`${lv?.name ?? r.level} · ${time(r.time)}`} className="w-[min(94vw,760px)]">
        <DialogBody>
          {typeof r.reqId === "string" && (
            <div className="mb-3 flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Pedido</span>
              <CopyField value={r.reqId} done="ID do pedido copiado." label="Copiar o ID do pedido" wrap />
            </div>
          )}
          {/* the whole line as JSON text: React escapes it, nothing in a log is ever rendered as HTML */}
          <pre className="max-h-[60vh] overflow-auto rounded-lg border bg-surface-2/60 p-3 font-mono text-xs leading-5 whitespace-pre-wrap break-all">
            {JSON.stringify(r, null, 2)}
          </pre>
        </DialogBody>
      </DialogContent>
    </Dialog>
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

  if (isForbidden(logs.error)) return <NoAccess what="os logs" />;
  return (
    <>
      <PageHeader
        title="Logs"
        description="As linhas de log desta instância do IdP, da mais recente à mais antiga; senhas, tokens e cookies saem ocultos."
      />
      <TableToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={req} onChange={setReq} placeholder="ID do pedido..." label="Filtrar pelo ID do pedido" />
          <Combobox
            label="Nível"
            value={level}
            onChange={setLevel}
            all={LEVELS[1] as { value: string; label: string }}
            options={LEVELS.filter((l) => l.value !== "info")}
            className="h-8 w-auto min-w-44"
          />
        </div>
        <Button size="sm" variant="ghost" className="h-8" disabled={logs.busy} onClick={logs.reload}>
          <RefreshCwIcon />
          Atualizar
        </Button>
      </TableToolbar>
      <ErrorBanner error={logs.error} onRetry={logs.reload} />
      {logs.busy && logs.items.length === 0 ? (
        <Loading what="logs" />
      ) : !logs.available ? (
        <Empty icon={<ScrollTextIcon />} hint="Ligue LOG_FILE e confira se LOG_DIR pode ser lido.">
          Esta instância não grava logs em arquivo.
        </Empty>
      ) : logs.items.length === 0 && !logs.cursor ? (
        <Empty icon={<SearchXIcon />} hint="Baixe o nível ou limpe o ID do pedido.">
          Nenhuma linha com esses filtros.
        </Empty>
      ) : (
        <>
          {logs.items.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-36">Quando</TableHead>
                  <TableHead className="w-20">Nível</TableHead>
                  <TableHead className="w-24">Origem</TableHead>
                  <TableHead>Mensagem</TableHead>
                  <TableHead className="w-28">Pedido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.items.map((r, i) => {
                  const lv = NAME[r.level as number];
                  return (
                    // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id; the list only grows at the end
                    <TableRow key={i} className="cursor-pointer" onClick={() => setOpen(r)}>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{time(r.time)}</TableCell>
                      <TableCell>
                        <Badge tone={lv?.tone ?? "neutral"} dot={false}>
                          {lv?.name ?? String(r.level)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{typeof r.ns === "string" ? r.ns : ""}</TableCell>
                      <TableCell className="max-w-0 truncate font-mono text-xs" title={say(r)}>
                        {say(r)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {typeof r.reqId === "string" ? r.reqId.slice(0, 8) : ""}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {logs.cursor && (
            <div className="mt-3 flex items-center justify-center gap-3 text-sm text-muted-foreground">
              {logs.items.length === 0 && <span>Nada nos trechos mais recentes.</span>}
              <Button size="sm" variant="ghost" disabled={logs.busy} onClick={logs.more}>
                Buscar mais antigos
              </Button>
            </div>
          )}
        </>
      )}
      {open && <Details r={open} onClose={() => setOpen(null)} />}
    </>
  );
}
