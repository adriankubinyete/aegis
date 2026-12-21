import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  DatabaseIcon,
  HourglassIcon,
  MemoryStickIcon,
  PowerIcon,
  SendIcon,
  XCircleIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, Stat } from "@/components/cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type Alert, type Checks, type HealthData, healthAlerts } from "@/lib/health";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { ErrorBanner, Loading, PageHeader, useLoad } from "../ui";

type Route = HealthData["routes"][number];
const EVERY_S = 30;
const TOP_ROUTES = 8;
/** a table that sits flush inside a card: the card already draws the frame */
const FLUSH = "[&_[data-slot=table-wrap]]:rounded-none [&_[data-slot=table-wrap]]:border-0";
const hhmm = (d: Date | string) => new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const n = (x: number) => x.toLocaleString("pt-BR");
const ddmm = (d: Date | string) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
/** "20/12, 10h–11h" */
const hourRange = (d: Date | string) => {
  const h = new Date(d).getHours();
  return `${ddmm(d)}, ${h}h–${(h + 1) % 24}h`;
};
/** the tooltip's title: the point's full date, not the short axis label */
const whenLabel = (_: unknown, payload: readonly { payload?: { when?: string } }[]) => payload[0]?.payload?.when ?? "";
const msText = (x: number | null) => (x === null ? "—" : `${n(x)} ms`);
const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
function since(d: Date | string) {
  const s = Math.floor((Date.now() - Date.parse(String(d))) / 1000);
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86_400)} dias`;
}
/** over 1 s is slow, over 300 ms worth a look */
const slowText = (ms: number | null) => ((ms ?? 0) > 1000 ? "text-destructive" : (ms ?? 0) > 300 ? "text-warn" : "");

/** The answer first: all good, or what is wrong, each with what to do and where. */
function Verdict({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0)
    return (
      <div role="status" className="flex items-center gap-3 rounded-xl border border-ok/30 bg-ok-bg px-4 py-3">
        <CheckCircle2Icon className="size-5 shrink-0 text-ok" aria-hidden />
        <div>
          <div className="font-medium">Tudo funcionando</div>
          <div className="text-sm text-muted-foreground">Nenhuma falha, lentidão ou fila parada agora.</div>
        </div>
      </div>
    );
  return (
    <ul aria-label="O que precisa de atenção" className="grid gap-2">
      {alerts.map((a) => (
        <li
          key={a.title}
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3",
            a.level === "error" ? "border-destructive/40 bg-destructive-bg" : "border-warn/30 bg-warn-bg",
          )}
        >
          {a.level === "error" ? (
            <XCircleIcon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          ) : (
            <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
          )}
          <div className="min-w-0 flex-1">
            <div className="font-medium">
              <span className="sr-only">{a.level === "error" ? "Falha: " : "Atenção: "}</span>
              {a.title}
            </div>
            <div className="text-sm break-words text-muted-foreground">{a.detail}</div>
          </div>
          {a.to && (
            <a href={a.to.href} className="shrink-0 text-sm text-link hover:underline">
              {a.to.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The numbers to read first: traffic, errors, speed, the queue, the database, the process. */
function Stats({ d }: { d: HealthData }) {
  const last5 = d.minutes.slice(-5);
  const reqPerMin = last5.length ? Math.round(last5.reduce((s, p) => s + p.requests, 0) / last5.length) : null;
  const p95 = last5.reduce<number | null>((x, p) => (p.p95Ms === null ? x : Math.max(x ?? 0, p.p95Ms)), null);
  const errors1h = d.minutes.reduce((s, p) => s + p.errors5xx, 0);
  const { pool } = d.instance;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat
        icon={<ActivityIcon />}
        label="Requisições por minuto"
        help="Média de requisições por minuto nos últimos 5 minutos, nesta instância."
        value={reqPerMin === null ? "—" : n(reqPerMin)}
      />
      <Stat
        icon={<XCircleIcon />}
        label="Erros 5xx (1 h)"
        help="Falhas da API na última hora: pedidos que ela não conseguiu atender. O normal é zero. O motivo de cada falha fica no log da API."
        value={n(errors1h)}
      />
      <Stat
        icon={<ClockIcon />}
        label="p95 (5 min)"
        help="95% das respostas dos últimos 5 minutos saíram neste tempo ou menos. Acima de 1 s, a API está lenta."
        value={msText(p95)}
      />
      <Stat
        icon={<SendIcon />}
        label="Webhooks na fila"
        help="Avisos aos aplicativos esperando envio. Se só cresce, um aplicativo não está respondendo."
        value={n(d.webhooks.pending)}
      />
      <Stat
        icon={<DatabaseIcon />}
        label="Conexões em uso"
        help="Conexões com o banco ocupadas agora por consultas."
        value={n(pool.total - pool.idle)}
      />
      <Stat
        icon={<HourglassIcon />}
        label="Esperando conexão"
        help="Consultas na fila por falta de conexão livre. Deve ficar em zero; acima disso o banco é o gargalo."
        value={n(pool.waiting)}
      />
      <Stat
        icon={<MemoryStickIcon />}
        label="Memória"
        help="Memória usada pelo processo da API nesta instância."
        value={`${n(d.instance.rssMb)} MB`}
      />
      <Stat
        icon={<PowerIcon />}
        label="No ar há"
        help="Tempo desde o último início desta instância. Os gráficos por minuto recomeçam a cada reinício."
        value={since(d.instance.startedAt)}
      />
    </div>
  );
}

const INSTANCE = <span className="text-xs text-muted-foreground">desta instância · 60 min</span>;
const EMPTY_MINUTES = (
  <p className="py-16 text-center text-sm text-muted-foreground">Sem dados ainda. Os dados são coletados a cada minuto.</p>
);
const axes = (unit = "") => [
  <CartesianGrid key="g" vertical={false} />,
  <XAxis key="x" dataKey="t" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />,
  <YAxis key="y" tickLine={false} axisLine={false} width={unit ? 72 : 40} allowDecimals={false} tickFormatter={(v) => `${n(v)}${unit}`} />,
];

const requestsConfig = {
  total: { label: "Requisições", color: "var(--link)" },
  r4xx: { label: "Recusadas (4xx)", color: "var(--warn)" },
  r5xx: { label: "Erro (5xx)", color: "var(--destructive)" },
} satisfies ChartConfig;
/** Not stacked: the total is the area, and each error kind is its own line from zero, so a line rises only with errors. */
function RequestsChart({ d }: { d: HealthData }) {
  const data = d.minutes.map((p) => ({
    t: hhmm(p.at),
    when: `${ddmm(p.at)}, ${hhmm(p.at)}`,
    total: p.requests,
    r4xx: p.errors4xx,
    r5xx: p.errors5xx,
  }));
  return (
    <Card title="Requisições por minuto" action={INSTANCE}>
      <CardContent>
        {data.length === 0 ? (
          EMPTY_MINUTES
        ) : (
          <ChartContainer config={requestsConfig} className="aspect-auto h-52 w-full">
            <AreaChart data={data} margin={{ left: 0, right: 8 }}>
              {axes()}
              <ChartTooltip content={<ChartTooltipContent indicator="line" labelFormatter={whenLabel} />} />
              <Area
                dataKey="total"
                type="monotone"
                stroke="var(--color-total)"
                fill="var(--color-total)"
                fillOpacity={0.12}
                strokeWidth={1.5}
                isAnimationActive={false}
              />
              {(["r4xx", "r5xx"] as const).map((k) => (
                <Area
                  key={k}
                  dataKey={k}
                  type="monotone"
                  stroke={`var(--color-${k})`}
                  fill="transparent"
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
              ))}
              <ChartLegend content={<ChartLegendContent />} />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

const latencyConfig = {
  p95: { label: "p95 da API", color: "var(--link)" },
  db: { label: "p95 do banco", color: "var(--muted-foreground)" },
} satisfies ChartConfig;
function LatencyChart({ d }: { d: HealthData }) {
  const data = d.minutes.map((p) => ({ t: hhmm(p.at), when: `${ddmm(p.at)}, ${hhmm(p.at)}`, p95: p.p95Ms, db: p.dbP95Ms }));
  return (
    <Card title="Tempo de resposta" action={INSTANCE}>
      <CardContent>
        {data.length === 0 ? (
          EMPTY_MINUTES
        ) : (
          <ChartContainer config={latencyConfig} className="aspect-auto h-52 w-full">
            <LineChart data={data} margin={{ left: 0, right: 8 }}>
              {axes(" ms")}
              <ChartTooltip content={<ChartTooltipContent indicator="line" labelFormatter={whenLabel} />} />
              <Line dataKey="p95" type="monotone" stroke="var(--color-p95)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line
                dataKey="db"
                type="monotone"
                stroke="var(--color-db)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
              <ChartLegend content={<ChartLegendContent />} />
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

const loginsConfig = {
  ok: { label: "Entraram", color: "var(--ok)" },
  failed: { label: "Falharam", color: "var(--destructive)" },
} satisfies ChartConfig;
function LoginsChart({ d }: { d: HealthData }) {
  const data = d.logins.map((h) => ({ t: `${new Date(h.hour).getHours()}h`, when: hourRange(h.hour), ok: h.ok, failed: h.failed }));
  return (
    <Card title="Logins" action={<span className="text-xs text-muted-foreground">por hora · 24 h</span>}>
      <CardContent>
        <ChartContainer config={loginsConfig} className="aspect-auto h-52 w-full">
          <BarChart data={data} margin={{ left: 0, right: 8 }}>
            {axes()}
            <ChartTooltip content={<ChartTooltipContent labelFormatter={whenLabel} />} />
            <Bar dataKey="ok" stackId="a" fill="var(--color-ok)" isAnimationActive={false} />
            <Bar dataKey="failed" stackId="a" fill="var(--color-failed)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <ChartLegend content={<ChartLegendContent />} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

/** Routes by p95; a click opens one route's numbers. */
function RoutesTable({ routes, onOpen }: { routes: Route[]; onOpen: (r: Route) => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-full">Rota</TableHead>
          <TableHead className="text-center whitespace-nowrap">Chamadas</TableHead>
          <TableHead className="text-center whitespace-nowrap">p95</TableHead>
          <TableHead className="text-center whitespace-nowrap">5xx</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {routes.map((r) => (
          <TableRow key={`${r.method} ${r.route}`} className="cursor-pointer" onClick={() => onOpen(r)}>
            <TableCell className="max-w-0 font-mono text-xs">
              <button type="button" className="block w-full truncate text-left hover:underline" title={`${r.method} ${r.route}`}>
                <span className="text-muted-foreground">{r.method}</span> {r.route}
              </button>
            </TableCell>
            <TableCell className="text-center whitespace-nowrap tabular-nums">{n(r.count)}</TableCell>
            <TableCell className={cn("text-center whitespace-nowrap tabular-nums", slowText(r.p95Ms))}>{msText(r.p95Ms)}</TableCell>
            <TableCell className={cn("text-center whitespace-nowrap tabular-nums", r.errorRate > 0 && "text-destructive")}>
              {r.errorRate > 0 ? pct(r.errorRate) : "—"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function RouteDetail({ r, total, onClose }: { r: Route | null; total: number; onClose: () => void }) {
  const rows: [string, string, string?][] = r
    ? [
        ["Chamadas", n(r.count), `${pct(total ? r.count / total : 0)} do tráfego`],
        ["p50", msText(r.p50Ms), "metade das respostas sai até aqui"],
        ["p95", msText(r.p95Ms), slowText(r.p95Ms) ? "lenta" : undefined],
        ["p99", msText(r.p99Ms), "as piores respostas"],
        ["Recusadas (4xx)", n(r.errors4xx), r.count ? pct(r.errors4xx / r.count) : undefined],
        ["Erros (5xx)", n(r.errors5xx), r.errors5xx ? `${pct(r.errorRate)} das chamadas; o motivo fica no log da API` : undefined],
      ]
    : [];
  return (
    <Dialog open={r !== null} onOpenChange={(o) => !o && onClose()}>
      {r && (
        <DialogContent title={`${r.method} ${r.route}`} description="Desde que esta instância subiu.">
          <DialogBody>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              {rows.map(([k, v, hint]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="tabular-nums">
                    <span className="font-medium">{v}</span>
                    {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </DialogBody>
        </DialogContent>
      )}
    </Dialog>
  );
}

function SlowRoutes({ routes }: { routes: Route[] }) {
  const [open, setOpen] = useState<Route | null>(null);
  const [all, setAll] = useState(false);
  const total = routes.reduce((s, r) => s + r.count, 0);
  const more =
    routes.length > TOP_ROUTES ? (
      <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
        Ver todas ({routes.length})
      </Button>
    ) : undefined;
  return (
    <Card title="Rotas mais lentas" action={more}>
      {routes.length === 0 ? (
        <p className="px-4 py-16 text-center text-sm text-muted-foreground">Sem dados ainda.</p>
      ) : (
        <div className={FLUSH}>
          <RoutesTable routes={routes.slice(0, TOP_ROUTES)} onOpen={setOpen} />
        </div>
      )}
      <Dialog open={all} onOpenChange={setAll}>
        <DialogContent
          title="Todas as rotas"
          description="Da mais lenta para a mais rápida (p95), desde que esta instância subiu."
          className="w-[min(92vw,56rem)]"
        >
          <DialogBody className={cn(FLUSH, "max-h-[70vh] overflow-y-auto p-0")}>
            <RoutesTable routes={routes} onOpen={setOpen} />
          </DialogBody>
        </DialogContent>
      </Dialog>
      <RouteDetail r={open} total={total} onClose={() => setOpen(null)} />
    </Card>
  );
}

/** The readiness checks with their error text (the public /readyz hides it). */
function ChecksTable({ checks }: { checks: Checks }) {
  return (
    <Card title="Verificações">
      <div className={FLUSH}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Verificação</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Latência</TableHead>
              <TableHead>Erro</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {Object.entries(checks).map(([k, c]) => (
              <TableRow key={k}>
                <TableCell className="font-mono text-xs">{k}</TableCell>
                <TableCell className="text-center">
                  <Badge tone={c.ok ? "success" : "error"}>{c.ok ? "ok" : "falhando"}</Badge>
                </TableCell>
                <TableCell className="text-center whitespace-nowrap tabular-nums">{c.ms} ms</TableCell>
                <TableCell className="text-destructive">{c.error ?? ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

export default function Health() {
  // health:read: the checks with their error text (the public /readyz hides it)
  const h = useLoad(() => unwrap(client.GET("/admin/health")), []);
  const m = useLoad(() => unwrap(client.GET("/admin/health/metrics")), []);
  const { reload: reloadChecks } = h;
  const { reload: reloadMetrics } = m;
  useEffect(() => {
    const t = setInterval(() => (reloadChecks(), reloadMetrics()), EVERY_S * 1000);
    return () => clearInterval(t);
  }, [reloadChecks, reloadMetrics]);

  const d = m.data;
  return (
    <>
      <PageHeader title="Saúde" description="Falhas, lentidão e filas do IdP." />
      <ErrorBanner error={h.error ?? m.error} onRetry={() => (h.reload(), m.reload())} />
      {(h.loading && !h.data) || (m.loading && !d) ? <Loading what="saúde" shape="page" /> : null}
      {d && (
        <div className="grid gap-4">
          <div aria-live="polite">
            <Verdict alerts={healthAlerts(d, h.data?.checks)} />
          </div>
          <Stats d={d} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <RequestsChart d={d} />
            <LatencyChart d={d} />
            <LoginsChart d={d} />
            <SlowRoutes routes={d.routes} />
          </div>
          {h.data && <ChecksTable checks={h.data.checks ?? {}} />}
        </div>
      )}
    </>
  );
}
