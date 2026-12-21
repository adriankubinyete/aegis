// What the health page asks someone to act on: each alert says what is wrong, what it does, and where to fix it.
// Pure: data in, alerts out. The limits are here, in one place.
import type { Res } from "../api";
import { href } from "../layout/nav";

export type HealthData = Res<"/admin/health/metrics", "get">;
export type Checks = Res<"/admin/health", "get">["checks"];
export type Alert = { level: "error" | "warn"; title: string; detail: string; to?: { href: string; label: string } };

export const LIMITS = {
  /** p95 of the last 5 minutes, ms */
  slowMs: 1000,
  /** failed sign-ins in the last hour */
  loginFailures: 20,
  /** the oldest webhook still waiting, minutes */
  webhookStuckMin: 10,
  eventLoopLagMs: 200,
  signingKeyDays: 90,
};

const sumOf = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
const maxOf = (xs: (number | null)[]) => xs.reduce<number | null>((m, x) => (x === null ? m : m === null ? x : Math.max(m, x)), null);

type Rule = (d: HealthData, checks: Checks | undefined, now: number) => Alert[];
const minutesAgo = (now: number, at: Date | string) => Math.floor((now - Date.parse(String(at))) / 60_000);

const failingChecks: Rule = (_d, checks) =>
  Object.entries(checks ?? {})
    .filter(([, c]) => !c.ok)
    .map(([name, c]) => ({ level: "error", title: `A verificação "${name}" está falhando`, detail: c.error ?? "sem detalhe" }));

const poolWaiting: Rule = (d) => {
  const pool = d.minutes.at(-1)?.poolWaiting ?? d.instance.pool.waiting;
  if (pool <= 0) return [];
  return [
    {
      level: "error",
      title: `${pool} consulta(s) esperando conexão com o banco`,
      detail: "O banco é o gargalo agora: as respostas ficam lentas. Veja as rotas mais lentas abaixo e o tamanho do pool.",
    },
  ];
};

const serverErrors: Rule = (d) => {
  const errors = sumOf(d.minutes.slice(-5), (p) => p.errors5xx);
  if (errors === 0) return [];
  const worst = [...d.routes].sort((a, b) => b.errorRate - a.errorRate)[0];
  const where =
    worst && worst.errorRate > 0
      ? `A rota com mais erros é ${worst.method} ${worst.route} (${Math.round(worst.errorRate * 100)}% das chamadas falharam). O motivo fica no log da API.`
      : "O motivo de cada falha fica no log da API.";
  return [{ level: "error", title: `${errors} erro(s) 5xx nos últimos 5 minutos`, detail: where }];
};

const refreshReuse: Rule = (d) => {
  const reuse = sumOf(d.minutes, (p) => p.refreshReuse);
  if (reuse === 0) return [];
  return [
    {
      level: "error",
      title: `Reuso de refresh token detectado (${reuse}x na última hora)`,
      detail: "Um token já usado voltou: pode ter sido roubado. A sessão foi revogada; veja quem foi na auditoria.",
      to: { href: href("audit"), label: "Abrir auditoria" },
    },
  ];
};

const slow: Rule = (d) => {
  const p95 = maxOf(d.minutes.slice(-5).map((p) => p.p95Ms));
  if (p95 === null || p95 <= LIMITS.slowMs) return [];
  const r = d.routes[0];
  return [
    {
      level: "warn",
      title: `Lento: p95 de ${p95} ms nos últimos 5 minutos`,
      detail: r ? `A rota mais lenta é ${r.method} ${r.route} (p95 ${r.p95Ms} ms).` : "Veja as rotas mais lentas abaixo.",
    },
  ];
};

const webhooksFailing: Rule = (d) =>
  d.webhooks.failing.map((f) => ({
    level: "warn",
    title: `Webhooks de ${f.name} falhando (${f.failed} nas últimas 24 h)`,
    detail: f.lastError ? `Último erro: ${f.lastError}` : "O aplicativo não respondeu como esperado.",
    to: { href: href("apps", f.applicationId), label: "Abrir o aplicativo" },
  }));

const webhooksStuck: Rule = (d, _c, now) => {
  const at = d.webhooks.oldestPendingAt;
  const min = at ? minutesAgo(now, at) : 0;
  if (min < LIMITS.webhookStuckMin) return [];
  return [
    {
      level: "warn",
      title: `A fila de webhooks está parada há ${min} min`,
      detail: `${d.webhooks.pending} aviso(s) esperando. Veja se o aplicativo de destino está no ar.`,
    },
  ];
};

const loginFailures: Rule = (d) => {
  const fails = d.logins.at(-1)?.failed ?? 0;
  if (fails < LIMITS.loginFailures) return [];
  return [
    {
      level: "warn",
      title: `${fails} logins falharam na última hora`,
      detail: "Pode ser alguém tentando senhas. Veja os e-mails e IPs na auditoria.",
      to: { href: href("audit"), label: "Abrir auditoria" },
    },
  ];
};

const eventLoop: Rule = (d) => {
  const lag = d.minutes.at(-1)?.eventLoopLagMs ?? null;
  if (lag === null || lag <= LIMITS.eventLoopLagMs) return [];
  return [
    {
      level: "warn",
      title: `A API está travando (${lag} ms de atraso no event loop)`,
      detail: "Algum trabalho pesado está bloqueando o processo; todas as respostas atrasam.",
    },
  ];
};

const noRedis: Rule = (d) =>
  d.instance.redis
    ? []
    : [
        {
          level: "warn",
          title: "Sem Redis",
          detail: "O limite de tentativas vale só nesta instância e o cache está desligado. Configure REDIS_URL em produção.",
        },
      ];

const oldKey: Rule = (d, _c, now) => {
  const days = d.signingKeySince ? Math.floor(minutesAgo(now, d.signingKeySince) / 1440) : 0;
  if (days < LIMITS.signingKeyDays) return [];
  return [
    {
      level: "warn",
      title: `A chave de assinatura tem ${days} dias`,
      detail: "Troque a chave (POST /admin/signing-keys/rotate). Os tokens já emitidos continuam válidos até vencer.",
    },
  ];
};

const RULES: Rule[] = [
  failingChecks,
  poolWaiting,
  serverErrors,
  refreshReuse,
  slow,
  webhooksFailing,
  webhooksStuck,
  loginFailures,
  eventLoop,
  noRedis,
  oldKey,
];

/** Every alert, the failures first. */
export function healthAlerts(d: HealthData, checks: Checks | undefined, now = Date.now()): Alert[] {
  return RULES.flatMap((r) => r(d, checks, now)).sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
}
