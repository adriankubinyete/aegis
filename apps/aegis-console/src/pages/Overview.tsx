// The console's home: who you are looking as, the counts that matter, what happened lately and your own security.
// Each block shows only when the person may see it (the API decides; a refused block is left out, not an error).
import {
  AppWindowIcon,
  BriefcaseIcon,
  ChevronRightIcon,
  MailIcon,
  MailXIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  UsersIcon,
  UserXIcon,
} from "lucide-react";
import type * as React from "react";
import { AppIcon } from "@/components/app-icon";
import { Avatar } from "@/components/avatar";
import { Card, Stat } from "@/components/cards";
import { DayBars } from "@/components/day-bars";
import { Badge } from "@/components/ui/badge";
import { CardContent, cardListClass, cardRowClass } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { plural } from "@/lib/chart";
import { actorText, EVENT } from "@/lib/events";
import { usePermissions } from "@/lib/perms";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
import { isForbidden, PageError, useLoad, when } from "../ui";

/** null when the API refuses (403) or fails: the block is just not shown */
/** no permission to read it here: null (the card hides); any other error stays one */
const orNull = <T,>(p: Promise<T>) => p.catch((e) => (isForbidden(e) ? null : Promise.reject(e)));

function MySecurity() {
  const s = useLoad(() => unwrap(client.GET("/admin/session")), []);
  if (!s.data) return null;
  const f = s.data.mfa;
  const issues = [
    !f.passkeys && !f.totp && "Nenhum segundo fator: cadastre uma chave de acesso ou um app autenticador.",
    (f.passkeys > 0 || f.totp) && f.recoveryCodes <= 3 && `Restam ${f.recoveryCodes} códigos de recuperação.`,
  ].filter(Boolean) as string[];
  return (
    <Card
      title="Sua segurança"
      action={
        <a className="text-xs text-link hover:underline" href={href("profile")}>
          Abrir
        </a>
      }
    >
      <CardContent className="flex items-center gap-3">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4.5 ${issues.length ? "bg-warn-bg text-warn" : "bg-ok-bg text-ok"}`}
        >
          {issues.length ? <ShieldAlertIcon /> : <ShieldCheckIcon />}
        </span>
        <div className="min-w-0 text-sm">
          {issues.length ? (
            <ul className="grid gap-1">
              {issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          ) : (
            <p>Tudo em ordem.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={f.passkeys ? "success" : "neutral"}>
              {f.passkeys} chave{f.passkeys === 1 ? "" : "s"}
            </Badge>
            <Badge tone={f.totp ? "success" : "neutral"}>App {f.totp ? "ativo" : "não configurado"}</Badge>
            <Badge tone={f.recoveryCodes > 3 ? "success" : f.recoveryCodes > 0 ? "warning" : "neutral"}>{f.recoveryCodes} códigos</Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Activity({ scope }: { scope: string | null }) {
  const a = useLoad(
    () => orNull(unwrap(client.GET("/admin/audit", { params: { query: { limit: 8, orgId: scope ?? undefined } } }))),
    [scope],
  );
  if (a.loading)
    return (
      <Card title="Atividade recente">
        <CardContent className="grid gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-3.5 w-3/4" />
          ))}
        </CardContent>
      </Card>
    );
  if (!a.data) return null; // no permission to read the audit here
  return (
    <Card
      title="Atividade recente"
      action={
        <a className="text-xs text-link hover:underline" href={href("audit")}>
          Ver auditoria
        </a>
      }
    >
      {a.data.items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum evento ainda.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="h-9 px-4 text-center font-medium">Data</th>
              <th className="h-9 px-4 text-left font-medium">Evento</th>
              <th className="h-9 px-4 text-center font-medium">Autor</th>
            </tr>
          </thead>
          <tbody className="[&_tr:last-child]:border-0 [&_tr]:border-b">
            {a.data.items.map((e) => (
              <tr key={e.id} className="animate-enter">
                <td className="h-10 px-4 text-center whitespace-nowrap text-muted-foreground tabular-nums">{when(e.at)}</td>
                <td className="h-10 px-4">{EVENT[e.action] ?? e.action}</td>
                <td className="h-10 px-4 text-center text-muted-foreground">
                  <span className="inline-flex max-w-full items-center gap-2">
                    {e.actorAppId ? (
                      <AppIcon id={e.actorAppId} url={null} name={e.actorAppName ?? "?"} size={20} />
                    ) : (
                      e.actorId &&
                      e.actorEmail && (
                        <Avatar url={userAvatar(e.actorId, e.actorAvatarUpdatedAt)} name={e.actorEmail} seed={e.actorId} size={20} round />
                      )
                    )}
                    <span className="truncate">{actorText(e)}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

type Data = Awaited<ReturnType<typeof readOverview>>;
const readOverview = (orgId: string | null) => unwrap(client.GET("/admin/overview", { params: { query: { orgId: orgId ?? undefined } } }));

/** The counts. A null one (the person may not read it) has no card. */
function Stats({ data, scope }: { data: Data | null | undefined; scope: string | null }) {
  const org = scope ? href("orgs", scope) : undefined;
  if (data === null) return null;
  const f = data?.factors;
  const cards = [
    !scope && { icon: <BriefcaseIcon />, label: "Organizações", value: data?.orgs, to: href("orgs") },
    !scope && { icon: <UsersIcon />, label: "Usuários", value: data?.users, to: href("users") },
    scope && { icon: <UsersIcon />, label: "Membros", value: data?.members, to: `${org}#membros` },
    { icon: <AppWindowIcon />, label: scope ? "Aplicativos liberados" : "Aplicativos", value: data?.apps, to: org ?? href("apps") },
    {
      icon: <MailIcon />,
      label: "Convites pendentes",
      value: data && (data.invites?.pending ?? null),
      to: org ? `${org}#convites` : href("users"),
    },
    {
      icon: <ShieldCheckIcon />,
      label: "Pessoas ativas com 2º fator",
      value: data && (f ? `${f.active - f.without} de ${f.active}` : null),
      to: org && `${org}#membros`,
    },
  ].filter((c) => !!c && c.value !== null) as { icon: React.ReactNode; label: string; value: number | string | undefined; to?: string }[];
  return (
    <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
      {cards.map((c) => (
        <Stat key={c.label} {...c} />
      ))}
    </div>
  );
}

/** Sign-ins to the applications, day by day. */
function Access({ access, loading }: { access: Data["access"] | undefined; loading: boolean }) {
  if (!loading && !access) return null;
  return (
    <Card title="Acessos aos aplicativos" action={<span className="text-xs text-muted-foreground">Últimos 30 dias</span>}>
      {!access ? (
        <CardContent>
          <Skeleton className="h-60 w-full" />
        </CardContent>
      ) : access.total === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          Ninguém entrou em um aplicativo nos últimos 30 dias. Cada entrada pelo Aegis aparece aqui.
        </p>
      ) : (
        <CardContent className="animate-enter">
          <p className="mb-5 text-sm text-muted-foreground">
            <span className="text-xl font-semibold text-foreground">{plural(access.total, "acesso", "acessos")}</span> de{" "}
            {plural(access.people, "pessoa", "pessoas")}
          </p>
          <DayBars days={access.days} label="Acessos aos aplicativos por dia" />
        </CardContent>
      )}
    </Card>
  );
}

/** What someone should act on, each with the list it is about. Nothing to do: no card. */
function Attention({ data, scope }: { data: Data | null | undefined; scope: string | null }) {
  if (!data) return null;
  const org = scope ? href("orgs", scope) : undefined;
  const n = {
    expired: data.invites?.expired ?? 0,
    factor: data.factors?.without ?? 0,
    app: data.noApp ?? 0,
    org: data.noOrg ?? 0,
  };
  const items = [
    {
      n: n.expired,
      icon: <MailXIcon />,
      text: plural(n.expired, "convite venceu", "convites venceram"),
      more: "sem resposta nos últimos 30 dias",
      to: org ? `${org}#convites-vencidos` : href("users"),
    },
    {
      n: n.factor,
      icon: <ShieldAlertIcon />,
      text: plural(n.factor, "pessoa", "pessoas"),
      more: "sem segundo fator",
      to: org && `${org}#membros-sem-fator`,
    },
    {
      n: n.app,
      icon: <AppWindowIcon />,
      text: plural(n.app, "membro", "membros"),
      more: "sem acesso a nenhum aplicativo",
      to: org && `${org}#membros-sem-aplicativo`,
    },
    {
      n: n.org,
      icon: <UserXIcon />,
      text: plural(n.org, "conta", "contas"),
      more: "sem nenhuma organização",
      to: `${href("users")}#sem-organizacao`,
    },
  ].filter((i) => i.n > 0);
  if (items.length === 0) return null;
  return (
    <Card title="Precisa de atenção">
      <ul className={cardListClass}>
        {items.map((i) => {
          const body = (
            <>
              <span className="shrink-0 text-warn [&_svg]:size-4">{i.icon}</span>
              <span className="min-w-0 flex-1">
                <b className="font-semibold">{i.text}</b> <span className="text-muted-foreground">{i.more}</span>
              </span>
              {i.to && <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />}
            </>
          );
          const cls = `flex min-h-10 items-center gap-3 ${cardRowClass}`;
          return (
            <li key={i.more} className="animate-enter">
              {i.to ? (
                <a href={i.to} className={cls}>
                  {body}
                </a>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function Overview() {
  const scope = useOrgScope();
  const perms = usePermissions(scope);
  const me = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })), []);
  const org = orgs.data?.items.find((o) => o.id === scope);
  const first = me.data?.name?.split(/\s+/)[0];
  const data = useLoad(() => orNull(readOverview(scope)), [scope]);
  const now = data.loading ? undefined : data.data; // never the previous org's numbers
  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        {org && <Avatar url={orgIcon(org)} name={org.name} seed={org.id} size={40} />}
        {/* the greeting waits for the name (and the chosen org): a placeholder title that changes a moment later blinks */}
        {me.loading || (scope && orgs.loading) ? (
          <div className="grid gap-2">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-3.5 w-56" />
          </div>
        ) : (
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{first ? `Olá, ${first}` : "Visão geral"}</h1>
            <p className="text-sm text-muted-foreground">{org ? `Vendo como ${org.name}.` : "Vendo todas as organizações."}</p>
          </div>
        )}
      </div>
      {/* nothing came (server off): the page error, in place of cards that would stay empty */}
      {data.error && !data.loading && !now ? (
        <PageError error={data.error} onRetry={data.reload} />
      ) : (
        <>
          <Stats data={now} scope={scope} />
          <div className="flex flex-wrap items-start gap-4">
            <div className="grid min-w-0 flex-[2_1_28rem] grid-cols-1 gap-4 empty:hidden">
              <Access access={now?.access} loading={data.loading && perms.can("audit:read")} />
              {perms.can("audit:read") && <Activity scope={scope} />}
            </div>
            <div className="grid max-w-xl min-w-0 flex-[1_1_20rem] grid-cols-1 gap-4">
              <Attention data={now} scope={scope} />
              <MySecurity />
            </div>
          </div>
        </>
      )}
    </>
  );
}
