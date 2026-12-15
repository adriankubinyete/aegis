// The console's home: who you are looking as, the counts that matter, what happened lately and your own security.
// Each block shows only when the person may see it (the API decides; a refused block is left out, not an error).
import { AppWindowIcon, BriefcaseIcon, MailIcon, ShieldAlertIcon, ShieldCheckIcon, UsersIcon } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Card, Stat } from "@/components/cards";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { orgIcon } from "@/lib/avatar";
import { EVENT } from "@/lib/events";
import { usePermissions } from "@/lib/perms";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
import { useLoad, when } from "../ui";

/** null when the API refuses (403) or fails: the block is just not shown */
const orNull = <T,>(p: Promise<T>) => p.catch(() => null);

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
        <a className="text-xs text-link hover:underline" href={href("security")}>
          Abrir
        </a>
      }
    >
      <div className="flex items-start gap-3 px-4 py-4">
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
            <p>Tudo em ordem: segundo fator ativo e códigos de recuperação disponíveis.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={f.passkeys ? "success" : "neutral"}>
              {f.passkeys} chave{f.passkeys === 1 ? "" : "s"}
            </Badge>
            <Badge tone={f.totp ? "success" : "neutral"}>App {f.totp ? "ativo" : "não configurado"}</Badge>
            <Badge tone={f.recoveryCodes > 3 ? "success" : f.recoveryCodes > 0 ? "warning" : "neutral"}>{f.recoveryCodes} códigos</Badge>
          </div>
        </div>
      </div>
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
        <div className="grid gap-3 p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-3.5 w-3/4" />
          ))}
        </div>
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
        <ul className="divide-y">
          {a.data.items.map((e) => (
            <li key={e.id} className="flex animate-enter items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 truncate">
                {EVENT[e.action] ?? e.action}
                <span className="text-muted-foreground"> · {e.actorEmail ?? "sistema"}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{when(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type Counts = { apps?: number; users?: number | string; invites?: number };

function Stats({ staff, scope, org, orgCount }: { staff: boolean; scope: string | null; org?: { id: string }; orgCount?: number }) {
  const counts = useLoad(async (): Promise<Counts> => {
    const q = { orgId: scope ?? undefined };
    const [apps, users, invites] = await Promise.all([
      staff ? orNull(unwrap(client.GET("/admin/apps", { params: { query: { ...q, limit: 1 } } }))) : null,
      staff ? orNull(unwrap(client.GET("/admin/users", { params: { query: { ...q, limit: 1 } } }))) : null,
      scope ? orNull(unwrap(client.GET("/admin/orgs/{id}/invitations", { params: { path: { id: scope }, query: { limit: 200 } } }))) : null,
    ]);
    const now = Date.now();
    return {
      apps: apps?.total, // the same count as the Aplicativos list (Aegis itself included)
      users: users?.total,
      invites: invites?.items.filter((i) => !i.acceptedAt && Date.parse(i.expiresAt) > now).length,
    };
  }, [scope, staff]);
  const v = (k: keyof Counts) => counts.data?.[k];
  /** shown while loading (skeleton), hidden when the API refused it */
  const has = (k: keyof Counts) => counts.loading || counts.data?.[k] !== undefined;
  return (
    <div className="mb-6 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      <Stat icon={<BriefcaseIcon />} label="Organizações" value={orgCount} to={org ? href("orgs", org.id) : href("orgs")} />
      {staff && has("apps") && <Stat icon={<AppWindowIcon />} label="Aplicativos" value={v("apps")} to={href("apps")} />}
      {staff && has("users") && <Stat icon={<UsersIcon />} label="Usuários" value={v("users")} to={href("users")} />}
      {scope && has("invites") && (
        <Stat icon={<MailIcon />} label="Convites pendentes" value={v("invites")} to={org && href("orgs", org.id)} />
      )}
    </div>
  );
}

export default function Overview({ staff }: { staff: boolean }) {
  const scope = useOrgScope();
  const perms = usePermissions(scope);
  const me = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })), []);
  const org = orgs.data?.items.find((o) => o.id === scope);
  const first = me.data?.name?.split(/\s+/)[0];
  const orgCount = orgs.data && (scope ? 1 : orgs.data.total);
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
      <Stats staff={staff} scope={scope} org={org} orgCount={orgCount} />
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[2_1_28rem] empty:hidden">{(staff || perms.can("audit:read")) && <Activity scope={scope} />}</div>
        <div className="max-w-xl min-w-0 flex-[1_1_20rem]">
          <MySecurity />
        </div>
      </div>
    </>
  );
}
