import { KeyRoundIcon, PauseCircleIcon, PlayCircleIcon, UserMinusIcon } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { PendingBar } from "@/components/pending-bar";
import { RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { notify } from "@/components/ui/sonner";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { Tip } from "@/components/ui/tooltip";
import { resourceTree, setMany } from "@/lib/matrix";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { useLeaveGuard } from "../router";
import {
  Check,
  Empty,
  ErrorBanner,
  FormDialog,
  Loading,
  PageTitle,
  Secret,
  Section,
  SwitchRow,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
type Member = Res<"/admin/orgs/{id}/members", "get">[number];
type OrgRole = Member["orgRole"];
const ORG_ROLES: OrgRole[] = ["OWNER", "ADMIN", "MEMBER"];
const ORG_ROLE_LABEL: Record<OrgRole, string> = { OWNER: "Dono", ADMIN: "Administrador", MEMBER: "Membro" };
const ORG_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };
const MEMBER_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
const ORG_KIND_LABEL: Record<string, string> = { PLATFORM: "Plataforma", CLIENT: "Cliente" };
type RolesByApp = Record<string, Role[]>;

function EditName({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const [v, setV] = useState(name);
  return (
    <FormDialog
      trigger="Editar nome"
      title="Editar organização"
      submit={() => unwrap(client.PATCH("/admin/orgs/{id}", { params: { path: { id } }, body: { name: v } }))}
      onDone={onDone}
    >
      <TextField label="Nome" name="name" required maxLength={120} value={v} onChange={(e) => setV(e.target.value)} />
    </FormDialog>
  );
}

const sameKey = (xs: string[]) => [...xs].sort().join(",");
const fromKey = (k: string) => new Set(k ? k.split(",") : []);

/**
 * One app in a member's access: roles, and direct permission grants (exceptions on top of the roles). Both are a local
 * draft; "Aplicar" saves what changed (roles, then grants: one audit event each). Grants need an org OWNER or staff.
 */
function AppRoles({
  orgId,
  member,
  appId,
  appName,
  roles,
  current,
  currentGrants,
  onSaved,
}: {
  orgId: string;
  member: Member;
  appId: string;
  appName: string;
  roles: Role[];
  current: string[];
  currentGrants: string[];
  onSaved: () => void;
}) {
  const perms = useLoad(() => unwrap(client.GET("/admin/apps/{id}/permissions", { params: { path: { id: appId } } })), [appId]);
  const [sel, setSel] = useState(new Set(current));
  const [grants, setGrants] = useState(new Set(currentGrants));
  // a new server state (after saving or reloading) resets the draft; keyed on the content, not the array
  const curKey = sameKey(current);
  const grantKey = sameKey(currentGrants);
  useEffect(() => setSel(fromKey(curKey)), [curKey]);
  useEffect(() => setGrants(fromKey(grantKey)), [grantKey]);
  const act = useAct();
  const roleDiff = roles.filter((r) => sel.has(r.id) !== current.includes(r.id)).length;
  const grantDiff = (perms.data ?? []).filter((p) => grants.has(p.id) !== currentGrants.includes(p.id)).length;
  useLeaveGuard(roleDiff + grantDiff > 0);
  const path = { params: { path: { id: orgId, memberId: member.id, appId } } };
  const save = () =>
    act.run(
      async () => {
        if (roleDiff)
          await unwrap(client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}", { ...path, body: { roleIds: [...sel] } }));
        if (grantDiff)
          await unwrap(
            client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}/permissions", { ...path, body: { permissionIds: [...grants] } }),
          );
      },
      () => (notify("success", `Acesso a ${appName} aplicado.`), onSaved()),
    );
  // what the selected roles already give, and through which role (shown greyed, not editable)
  const via = new Map<string, string[]>();
  for (const r of roles) if (sel.has(r.id)) for (const p of r.permissionIds) via.set(p, [...(via.get(p) ?? []), r.name]);
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 font-medium">{appName}</legend>
      <ErrorBanner error={act.error} />
      {roles.length === 0 ? (
        <Empty>Este aplicativo não tem papéis.</Empty>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {roles.map((r) => (
            <Check key={r.id} label={r.name} checked={sel.has(r.id)} onChange={(v) => setSel((x) => setMany(x, [r.id], v))} />
          ))}
        </div>
      )}
      {perms.data && perms.data.length > 0 && (
        <details className="mt-3" open={currentGrants.length > 0 || undefined}>
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Exceções: permissões além dos papéis {currentGrants.length > 0 && `(${currentGrants.length})`}
          </summary>
          <p className="mt-1 mb-2 text-xs text-muted-foreground">
            Só o dono da organização ou a equipe da plataforma dá exceções. Cada mudança fica na auditoria.
          </p>
          <div className="grid gap-0.5">
            {resourceTree(perms.data).map((n) => (
              <Fragment key={n.path}>
                <div className="font-mono text-xs font-semibold" style={{ paddingLeft: `${n.depth * 1.25}rem` }}>
                  {n.label}
                </div>
                {n.perms.map((p) => {
                  const inherited = via.get(p.id);
                  const changed = grants.has(p.id) !== currentGrants.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className={cn("flex items-center gap-2 rounded px-1 font-mono text-xs", changed && "bg-warn-bg")}
                      style={{ paddingLeft: `${0.75 + n.depth * 1.25}rem` }}
                    >
                      <Checkbox
                        checked={inherited ? true : grants.has(p.id)}
                        disabled={!!inherited || act.busy}
                        onCheckedChange={(v) => setGrants((x) => setMany(x, [p.id], v === true))}
                        id={`grant-${member.id}-${p.id}`}
                        aria-label={`Exceção: ${p.key}`}
                      />
                      <label htmlFor={`grant-${member.id}-${p.id}`}>{p.action}</label>
                      {inherited ? (
                        <span className="text-muted-foreground">via {inherited.join(", ")}</span>
                      ) : (
                        grants.has(p.id) && <Badge tone="warning">exceção</Badge>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </details>
      )}
      <PendingBar
        count={roleDiff + grantDiff}
        busy={act.busy}
        onApply={save}
        onDiscard={() => (setSel(new Set(current)), setGrants(new Set(currentGrants)))}
      />
    </fieldset>
  );
}

function MemberAccess({
  orgId,
  member,
  appIds,
  appName,
  roles,
}: {
  orgId: string;
  member: Member;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const cur = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members/{memberId}/apps", { params: { path: { id: orgId, memberId: member.id } } })),
    [orgId, member.id],
  );
  if (cur.loading) return <Loading what="acesso" />;
  if (cur.error) return <ErrorBanner error={cur.error} />;
  if (appIds.length === 0) return <Empty>A organização não tem acesso liberado a nenhum aplicativo.</Empty>;
  return (
    <>
      {appIds.map((a) => (
        <AppRoles
          key={a}
          orgId={orgId}
          member={member}
          appId={a}
          appName={appName(a)}
          roles={roles[a] ?? []}
          current={cur.data?.find((x) => x.applicationId === a)?.roleIds ?? []}
          currentGrants={cur.data?.find((x) => x.applicationId === a)?.permissionIds ?? []}
          onSaved={cur.reload}
        />
      ))}
    </>
  );
}

function Invite({
  orgId,
  appIds,
  appName,
  roles,
  onDone,
}: {
  orgId: string;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  onDone: () => void;
}) {
  const [email, setEmail] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const [sel, setSel] = useState<string[]>([]);
  const [created, setCreated] = useState<{ email: string; link: string; emailed: boolean } | null>(null);
  return (
    <>
      <FormDialog
        trigger="Convidar membro"
        title="Convidar membro"
        submitLabel="Enviar convite"
        submit={async () => {
          const r = await unwrap(
            client.POST("/admin/orgs/{id}/invitations", { params: { path: { id: orgId } }, body: { email, orgRole, roleIds: sel } }),
          );
          setCreated({ email: r.email, link: r.link, emailed: r.emailed });
        }}
        onDone={() => (setEmail(""), setSel([]), onDone())}
      >
        <TextField
          label="E-mail"
          name="email"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div className="grid gap-1">
          <label htmlFor="inv-role" className="text-xs font-medium text-muted-foreground">
            Papel na organização
          </label>
          <select
            id="inv-role"
            className="h-8 rounded-md border bg-background px-2"
            value={orgRole}
            onChange={(e) => setOrgRole(e.target.value as OrgRole)}
          >
            {ORG_ROLES.map((r) => (
              <option key={r} value={r}>
                {ORG_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
        {appIds.map((a) => (
          <fieldset key={a}>
            <legend className="mb-1 text-xs font-medium text-muted-foreground">Papéis em {appName(a)}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {(roles[a] ?? []).map((r) => (
                <Check
                  key={r.id}
                  label={r.name}
                  checked={sel.includes(r.id)}
                  onChange={(v) => setSel((s) => (v ? [...s, r.id] : s.filter((x) => x !== r.id)))}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </FormDialog>
      {created &&
        (created.emailed ? (
          <p role="status" className="my-3 rounded-md border p-3">
            Convite enviado por e-mail para <strong>{created.email}</strong>.{" "}
            <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
              Fechar
            </Button>
          </p>
        ) : (
          <Secret
            label={`Link de convite para ${created.email}. Nenhum e-mail foi enviado: envie você mesmo (válido por 7 dias, uso único).`}
            value={created.link}
            onDismiss={() => setCreated(null)}
          />
        ))}
    </>
  );
}

/** One member: role select, suspend/remove actions, and the expandable app-access editor. */
function MemberRow({
  orgId,
  member: m,
  open,
  onToggle,
  act,
  reload,
  appIds,
  appName,
  roles,
}: {
  orgId: string;
  member: Member;
  open: boolean;
  onToggle: () => void;
  act: ReturnType<typeof useAct>;
  reload: () => void;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const mp = { params: { path: { id: orgId, memberId: m.id } } };
  return (
    <>
      <TableRow>
        <TableCell>
          <span className="inline-flex items-center gap-2">
            {m.email}
            {m.customAccess && (
              <Tip text="Tem exceções: permissões dadas direto, além dos papéis.">
                <Badge tone="warning">personalizado</Badge>
              </Tip>
            )}
          </span>
        </TableCell>
        <TableCell>{m.name}</TableCell>
        <TableCell>
          <select
            aria-label={`Papel de ${m.email}`}
            className="h-7 rounded-md border bg-background px-1"
            value={m.orgRole}
            disabled={act.busy}
            onChange={(e) =>
              act.run(
                () =>
                  unwrap(
                    client.PATCH("/admin/orgs/{id}/members/{memberId}", {
                      ...mp,
                      body: { orgRole: e.target.value as OrgRole },
                    }),
                  ),
                reload,
              )
            }
          >
            {ORG_ROLES.map((r) => (
              <option key={r} value={r}>
                {ORG_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </TableCell>
        <TableCell>
          <Badge variant={m.status === "ACTIVE" ? "outline" : "destructive"}>{MEMBER_STATUS_LABEL[m.status] ?? m.status}</Badge>
        </TableCell>
        <TableCell className="whitespace-nowrap">
          <RowActions
            label={`Ações de ${m.email}`}
            disabled={act.busy}
            actions={[
              {
                label: open ? "Fechar acesso aos aplicativos" : "Acesso aos aplicativos",
                icon: <KeyRoundIcon />,
                onSelect: onToggle,
              },
              {
                label: m.status === "ACTIVE" ? "Suspender" : "Reativar",
                icon: m.status === "ACTIVE" ? <PauseCircleIcon /> : <PlayCircleIcon />,
                danger: m.status === "ACTIVE",
                onSelect: () =>
                  act.run(
                    () =>
                      unwrap(
                        m.status === "ACTIVE"
                          ? client.POST("/admin/orgs/{id}/members/{memberId}/suspend", mp)
                          : client.POST("/admin/orgs/{id}/members/{memberId}/unsuspend", mp),
                      ),
                    reload,
                  ),
              },
              {
                label: "Remover da organização",
                icon: <UserMinusIcon />,
                danger: true,
                onSelect: () =>
                  confirm(`Remover ${m.email}?`) && act.run(() => unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}", mp)), reload),
              },
            ]}
          />
        </TableCell>
      </TableRow>
      {open && (
        <TableRow>
          <TableCell colSpan={5} className="bg-muted">
            <MemberAccess orgId={orgId} member={m} appIds={appIds} appName={appName} roles={roles} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

type Org = Res<"/admin/orgs/{id}", "get">;
/** Name, status, suspend toggle, facts and MFA policy of one organization. */
function OrgHeader({ org: o, act, reload }: { org: Org; act: ReturnType<typeof useAct>; reload: () => void }) {
  const id = o.id;
  const p = { params: { path: { id } } };
  const suspended = o.status === "SUSPENDED";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageTitle>
          {o.name} <Badge variant={suspended ? "destructive" : "outline"}>{ORG_STATUS_LABEL[o.status] ?? o.status}</Badge>
        </PageTitle>
        <div className="flex gap-2">
          <EditName id={id} name={o.name} onDone={reload} />
          <Button
            disabled={act.busy}
            onClick={() =>
              act.run(
                () => unwrap(suspended ? client.POST("/admin/orgs/{id}/unsuspend", p) : client.POST("/admin/orgs/{id}/suspend", p)),
                reload,
              )
            }
          >
            {suspended ? "Reativar" : "Suspender"}
          </Button>
        </div>
      </div>
      <dl className="mb-3 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
        <dt className="text-muted-foreground">Slug</dt>
        <dd>{o.slug}</dd>
        <dt className="text-muted-foreground">Tipo</dt>
        <dd>{ORG_KIND_LABEL[o.kind] ?? o.kind}</dd>
        <dt className="text-muted-foreground">Criado em</dt>
        <dd>{when(o.createdAt)}</dd>
      </dl>
      <SwitchRow
        label="Exigir segundo fator de todos os membros"
        help="Todo membro precisa entrar com uma chave de acesso em qualquer aplicativo desta organização."
        checked={o.requireMfa}
        disabled={act.busy}
        onChange={(v) => act.run(() => unwrap(client.PATCH("/admin/orgs/{id}", { ...p, body: { requireMfa: v } })), reload)}
      />
    </>
  );
}

/** Pending and accepted invitations of an org, with the invite dialog. */
function Invitations({
  orgId,
  appIds,
  appName,
  roles,
}: {
  orgId: string;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const invites = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/invitations", { params: { path: { id: orgId } } })), [orgId]);
  const paged = usePaged(invites.data);
  return (
    <Section title="Convites">
      <TableToolbar className="mb-2" pager={invites.data?.length ? <Pager paged={paged} noun="convites" /> : undefined}>
        <Invite orgId={orgId} appIds={appIds} appName={appName} roles={roles} onDone={invites.reload} />
      </TableToolbar>
      <ErrorBanner error={invites.error} />
      {invites.loading ? (
        <Loading what="convites" />
      ) : invites.data?.length === 0 ? (
        <Empty>Nenhum convite.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>E-mail</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>Expira em</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell>{i.email}</TableCell>
                <TableCell>{ORG_ROLE_LABEL[i.orgRole] ?? i.orgRole}</TableCell>
                <TableCell>{when(i.expiresAt)}</TableCell>
                <TableCell>
                  <Badge>{i.acceptedAt ? "Aceito" : "Pendente"}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

/** The members table: the "personalizado" flag marks direct grants, and a filter shows only those members. */
function Members({
  orgId,
  members,
  rolesError,
  act,
  appIds,
  appName,
  roles,
}: {
  orgId: string;
  members: { data?: Member[]; loading: boolean; error: unknown; reload: () => void };
  rolesError: unknown;
  act: ReturnType<typeof useAct>;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const [openMember, setOpenMember] = useState<string>();
  const [onlyCustom, setOnlyCustom] = useState(false);
  const shown = onlyCustom ? members.data?.filter((m) => m.customAccess) : members.data;
  const pagedMembers = usePaged(shown);
  const customCount = members.data?.filter((m) => m.customAccess).length ?? 0;
  const id = orgId;
  return (
    <Section title="Membros">
      <ErrorBanner error={members.error} />
      <ErrorBanner error={rolesError} />
      {members.loading ? (
        <Loading what="membros" />
      ) : members.data?.length === 0 ? (
        <Empty>Nenhum membro.</Empty>
      ) : (
        <>
          <TableToolbar pager={<Pager paged={pagedMembers} noun="membros" />}>
            {customCount > 0 && <Check label={`Só com exceções (${customCount})`} checked={onlyCustom} onChange={setOnlyCustom} />}
          </TableToolbar>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Papel</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedMembers.items.map((m) => (
                <MemberRow
                  key={m.id}
                  orgId={id}
                  member={m}
                  open={openMember === m.id}
                  onToggle={() => setOpenMember(openMember === m.id ? undefined : m.id)}
                  act={act}
                  reload={members.reload}
                  appIds={appIds}
                  appName={appName}
                  roles={roles}
                />
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </Section>
  );
}

export default function OrgDetail({ id }: { id: string }) {
  const p = { params: { path: { id } } };
  const org = useLoad(() => unwrap(client.GET("/admin/orgs/{id}", p)), [id]);
  const members = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/members", p)), [id]);
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", p)), [id]);
  const apps = useLoad(() => unwrap(client.GET("/admin/apps")), []); // 403 for non-staff: fall back to ids
  const act = useAct();

  const appIds = entitled.data ?? [];
  const names = new Map(apps.data?.map((a) => [a.id, a.name]));
  const appName = (a: string) => names.get(a) ?? a;
  const roles = useLoad(async (): Promise<RolesByApp> => {
    const all = await Promise.all(appIds.map((a) => unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: a } } }))));
    return Object.fromEntries(appIds.map((a, i) => [a, all[i] ?? []]));
  }, [appIds.join(",")]);

  const o = org.data;

  return (
    <>
      <p>
        <a className="text-link underline" href={href("orgs")}>
          ← Organizações
        </a>
      </p>
      <ErrorBanner error={org.error} />
      <ErrorBanner error={act.error} />
      {org.loading && <Loading what="organização" />}
      {o && <OrgHeader org={o} act={act} reload={org.reload} />}

      <Members orgId={id} members={members} rolesError={roles.error} act={act} appIds={appIds} appName={appName} roles={roles.data ?? {}} />

      <Invitations orgId={id} appIds={appIds} appName={appName} roles={roles.data ?? {}} />

      <Section title="Aplicativos liberados">
        <ErrorBanner error={entitled.error} />
        {apps.error ? (
          <p className="mb-2 text-muted-foreground">Os nomes dos aplicativos não estão disponíveis para sua conta; mostrando os IDs.</p>
        ) : null}
        {entitled.loading || (apps.loading && !apps.data) ? (
          <Loading what="aplicativos liberados" />
        ) : (
          <div className="grid gap-2">
            {/* Staff: every app is toggleable. Otherwise only the entitled ids (names unknown). */}
            {(apps.data ? apps.data.map((a) => a.id) : appIds).map((a) => (
              <SwitchRow
                key={a}
                label={appName(a)}
                checked={appIds.includes(a)}
                disabled={act.busy}
                onChange={(v) =>
                  act.run(
                    () =>
                      unwrap(
                        v
                          ? client.PUT("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a } } })
                          : client.DELETE("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a } } }),
                      ),
                    entitled.reload,
                  )
                }
              />
            ))}
            {appIds.length === 0 && !apps.data && <Empty>Nenhum aplicativo liberado.</Empty>}
          </div>
        )}
      </Section>
    </>
  );
}
