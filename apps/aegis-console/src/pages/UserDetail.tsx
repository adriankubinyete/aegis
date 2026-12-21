import {
  ChevronRightIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LinkIcon,
  ListOrderedIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  PlusIcon,
  ShieldOffIcon,
  SmartphoneIcon,
  Trash2Icon,
  UserMinusIcon,
} from "lucide-react";
import type * as React from "react";
import { type FormEvent, useState } from "react";
import { AegisAccess, useAegis } from "@/components/aegis-access";
import { AppIcon } from "@/components/app-icon";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { usePasswordLinks } from "@/components/link-actions";
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { type RowAction, RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, cardClass, cardListClass, cardRowClass } from "@/components/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { UserDeleteDialog } from "@/components/user-delete";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { actorText, EVENT } from "@/lib/events";
import { originText } from "@/lib/origin";
import { usePermissions } from "@/lib/perms";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { navigate } from "../router";
import {
  ActionError,
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  FormErrorLine,
  isForbidden,
  Loading,
  NoAccess,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";
import { MemberAccess, type RolesByApp } from "./OrgDetail";

type Overview = Res<"/admin/users/{id}/overview", "get">;
type Membership = Overview["memberships"][number];
type OrgRole = Membership["orgRole"];

const ORG_ROLE_LABEL: Record<OrgRole, string> = { OWNER: "Dono", ADMIN: "Administrador", MEMBER: "Membro" };
const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
const statusTone = (s: string) => (s === "ACTIVE" ? "success" : "error") as "success" | "error";
const secondFactor = (f: Overview["factors"]) =>
  [f.passkeys > 0 && "chave de acesso", f.totp && "app autenticador"].filter(Boolean).join(" + ") || "nenhum";

/** Tabs on the header's bottom line: the active one gets a 2px bar in the brand color (like a GitHub repo header). */

/**
 * One person across every organization (users:read in Aegis): the account, its organizations with app access, factors and
 * activity. Org owners and admins keep using the organization's members table.
 */
export default function UserDetail({ id }: { id: string }) {
  const o = useLoad(() => unwrap(client.GET("/admin/users/{id}/overview", { params: { path: { id } } })), [id]);
  const [tab, setTab] = useState("overview");
  const { can } = usePermissions(null);
  if (o.loading) return <Loading what="usuário" shape="page" />;
  if (isForbidden(o.error)) return <NoAccess what="este usuário" />;
  if (o.error || !o.data) return <ErrorBanner error={o.error} onRetry={o.reload} />;
  const d = o.data;
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <PageBand
        header={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <UserPicture user={d.user} canChange={can("users.avatar:manage")} onDone={o.reload} />
              <div className="min-w-0">
                {/* the status next to the name; the email alone on the line below */}
                <div className="flex min-w-0 items-center gap-2">
                  <h1 className="truncate text-xl font-semibold">{d.user.name}</h1>
                  {d.user.status === "ACTIVE" && !d.user.activated ? (
                    <Badge tone="warning">Aguardando ativação</Badge>
                  ) : (
                    <Badge tone={statusTone(d.user.status)}>{STATUS_LABEL[d.user.status] ?? d.user.status}</Badge>
                  )}
                </div>
                <div className="truncate text-sm text-muted-foreground">
                  {d.user.email} · {d.user.emailVerifiedAt ? "e-mail verificado" : "e-mail não verificado"}
                </div>
              </div>
            </div>
            <AccountActions user={d.user} onDone={o.reload} />
          </div>
        }
      >
        <TabsTrigger value="overview" className={bandTab}>
          Visão geral
        </TabsTrigger>
        <TabsTrigger value="orgs" className={bandTab}>
          Organizações <TabCount n={d.memberships.length} />
        </TabsTrigger>
        <TabsTrigger value="access" className={bandTab}>
          Acessos
        </TabsTrigger>
        {can("permissions:manage") && (
          <TabsTrigger value="aegis" className={bandTab}>
            Aegis
          </TabsTrigger>
        )}
        <TabsTrigger value="security" className={bandTab}>
          Segurança
        </TabsTrigger>
        <TabsTrigger value="activity" className={bandTab}>
          Atividade
        </TabsTrigger>
      </PageBand>

      <TabsContent value="overview">
        <OverviewTab d={d} onOpenOrgs={() => setTab("orgs")} />
      </TabsContent>
      <TabsContent value="orgs">
        <OrgsTab d={d} onChanged={o.reload} />
      </TabsContent>
      <TabsContent value="access">
        <AccessTab d={d} />
      </TabsContent>
      {can("permissions:manage") && (
        <TabsContent value="aegis">
          <AegisTab user={d.user} />
        </TabsContent>
      )}
      <TabsContent value="security">
        <SecurityTab d={d} onChanged={o.reload} />
      </TabsContent>
      <TabsContent value="activity">
        <ActivityTab id={id} />
      </TabsContent>
    </Tabs>
  );
}

function UserPicture({ user: u, canChange, onDone }: { user: Overview["user"]; canChange: boolean; onDone: () => void }) {
  const look = { url: userAvatar(u.id, u.avatarUpdatedAt), name: u.name || u.email, seed: u.id, round: true };
  const p = { params: { path: { id: u.id } } };
  if (!canChange) return <Avatar {...look} size={44} />;
  return (
    <AvatarEditor
      {...look}
      upload={(image) => unwrap(client.PUT("/admin/users/{id}/avatar", { ...p, body: { image } }))}
      remove={() => unwrap(client.DELETE("/admin/users/{id}/avatar", p))}
      onDone={onDone}
    />
  );
}

/** The same access as on the Aegis screen, from the person's side. */
function AegisTab({ user }: { user: Overview["user"] }) {
  const a = useAegis();
  if (a.error) return <ErrorBanner error={a.error} onRetry={a.reload} />;
  if (!a.data) return <Loading what="acesso ao Aegis" shape="lines" />;
  return (
    <AegisAccess
      userId={user.id}
      name={user.name || user.email}
      person={a.data.people.find((p) => p.userId === user.id)}
      groups={a.data.groups}
      onSaved={a.reload}
    />
  );
}

/** One column of the drilldown: a small title, then its rows (scrolling inside when there are many). */
function DrillColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0">
      <div className="shrink-0 px-3 pt-3 pb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 max-lg:max-h-72">{children}</div>
    </div>
  );
}

/** A row of a drilldown column: picked, it stays highlighted; the chevron says it opens the next column. */
function DrillRow({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-current={on}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-100 hover:bg-surface-2",
        on && "bg-surface-2 font-medium",
      )}
    >
      {children}
      <ChevronRightIcon className={cn("ml-auto size-3.5 shrink-0 text-muted-foreground", !on && "opacity-0")} />
    </button>
  );
}

/**
 * "Acessos": a drilldown to one app of one org. Pick the organization, then the application (each says whether the
 * person has access), then manage the roles and exceptions of that one app on the right.
 */
function AccessTab({ d }: { d: Overview }) {
  const [orgId, setOrgId] = useState(d.memberships[0]?.orgId);
  const m = d.memberships.find((x) => x.orgId === orgId);
  if (d.memberships.length === 0) return <Empty>Não está em nenhuma organização.</Empty>;
  return (
    <div className="grid overflow-hidden rounded-[12px] border lg:h-[calc(100dvh-15rem)] lg:min-h-[28rem] lg:grid-cols-[15rem_17rem_minmax(0,1fr)]">
      <DrillColumn title="Organização">
        {d.memberships.map((x) => (
          <DrillRow key={x.orgId} on={x.orgId === orgId} onClick={() => setOrgId(x.orgId)}>
            <Avatar url={orgIcon({ id: x.orgId, iconUpdatedAt: x.orgIconUpdatedAt })} name={x.orgName} seed={x.orgId} size={24} />
            <span className="min-w-0">
              <span className="block truncate">{x.orgName}</span>
              <span className="block truncate text-xs font-normal text-muted-foreground">{ORG_ROLE_LABEL[x.orgRole]}</span>
            </span>
          </DrillRow>
        ))}
      </DrillColumn>
      {m && <OrgAccess key={m.memberId} m={m} />}
    </div>
  );
}

/** The org's apps (with or without access for this person) and, for the one picked, its access editor. */
function OrgAccess({ m }: { m: Membership }) {
  const p = { params: { path: { id: m.orgId } } };
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", p)), [m.orgId]);
  const access = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members/{memberId}/apps", { params: { path: { id: m.orgId, memberId: m.memberId } } })),
    [m.memberId],
  );
  const appIds = (entitled.data ?? []).map((a) => a.id);
  const [appId, setAppId] = useState<string>();
  const current = appId && appIds.includes(appId) ? appId : appIds[0];
  const roles = useLoad(
    async (): Promise<RolesByApp> =>
      current ? { [current]: await unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: current } } })) } : {},
    [current],
  );
  const app = (id: string) => entitled.data?.find((a) => a.id === id);
  const has = new Set((access.data ?? []).map((a) => a.applicationId));
  return (
    <>
      <DrillColumn title="Aplicativo">
        <ErrorBanner error={entitled.error ?? access.error} onRetry={() => (entitled.reload(), access.reload())} />
        {entitled.loading || access.loading ? (
          <Loading what="aplicativos" shape="lines" />
        ) : appIds.length === 0 ? (
          <p className="px-2.5 py-2 text-sm text-muted-foreground">Esta organização não tem aplicativos liberados.</p>
        ) : (
          appIds.map((a) => (
            <DrillRow key={a} on={a === current} onClick={() => setAppId(a)}>
              <AppIcon id={a} url={app(a)?.iconUrl ?? null} name={app(a)?.name ?? a} size={24} />
              <span className="min-w-0">
                <span className="block truncate">{app(a)?.name ?? a}</span>
                <span className={cn("block text-xs font-normal", has.has(a) ? "text-ok" : "text-muted-foreground")}>
                  {has.has(a) ? "com acesso" : "sem acesso"}
                </span>
              </span>
            </DrillRow>
          ))
        )}
      </DrillColumn>
      <div className="min-h-0 min-w-0 overflow-y-auto p-4">
        {current ? (
          <>
            {/* where we are: org › app */}
            <div className="mb-3 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span className="truncate">{m.orgName}</span>
              <ChevronRightIcon className="size-3.5 shrink-0" />
              <span className="truncate font-medium text-foreground">{app(current)?.name ?? current}</span>
            </div>
            <ErrorBanner error={roles.error} onRetry={roles.reload} />
            {roles.loading ? (
              <Loading what="papéis" shape="lines" />
            ) : (
              <MemberAccess
                key={current}
                orgId={m.orgId}
                member={{ id: m.memberId }}
                appIds={[current]}
                appName={(a) => app(a)?.name ?? a}
                roles={roles.data ?? {}}
                pickGroups={false}
                onChange={access.reload}
              />
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Escolha um aplicativo.</p>
        )}
      </div>
    </>
  );
}

/** Someone else's name (one's own is changed on the Profile page). Mounted while open: it starts from the current name. */
function RenameUser({ user, onOpenChange, onDone }: { user: Overview["user"]; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const [name, setName] = useState(user.name);
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={`Renomear ${user.email}`}
      description="O nome que as pessoas e os aplicativos veem. Os aplicativos recebem o novo no próximo login."
      submit={() => unwrap(client.PATCH("/admin/users/{id}", { params: { path: { id: user.id } }, body: { name } }))}
      onDone={() => (notify("success", "Nome alterado."), onDone())}
    >
      <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
    </FormDialog>
  );
}

/** Suspend / reactivate and reset factors: rare and heavy, so behind one menu in the header. */
function AccountActions({ user, onDone }: { user: Overview["user"]; onDone: () => void }) {
  const act = useAct();
  const links = usePasswordLinks();
  const { can } = usePermissions(null);
  const [deleting, setDeleting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const linkItems = can("users.password:reset") ? links.actions(user) : [];
  const canRename = can("users:update");
  const suspended = user.status === "SUSPENDED";
  const p = { params: { path: { id: user.id } } };
  const toggle = async () => {
    if (
      !suspended &&
      !(await askConfirm(
        `Suspender a conta de ${user.email}? A pessoa não entra em nenhum aplicativo, de nenhuma organização, e as sessões dela são encerradas até reativar.`,
      ))
    )
      return;
    act.run(
      () => unwrap(suspended ? client.POST("/admin/users/{id}/unsuspend", p) : client.POST("/admin/users/{id}/suspend", p)),
      () => (notify("success", suspended ? "Conta reativada." : "Conta suspensa."), onDone()),
    );
  };
  const reset = async () => {
    if (
      !(await askConfirm(
        `Redefinir o segundo fator de ${user.email}? As chaves de acesso, o app autenticador e os códigos de recuperação serão apagados, e o Google será desconectado.`,
      ))
    )
      return;
    act.run(
      () => unwrap(client.POST("/admin/users/{id}/reset-factors", { ...p, body: null })),
      () => (notify("success", "Segundo fator redefinido."), onDone()),
    );
  };
  // the safe ones first; the heavy ones after a separator, in red (reactivating is not heavy)
  const actions: RowAction[] = [
    ...(canRename ? [{ label: "Editar dados", icon: <PencilIcon />, onSelect: () => setRenaming(true) }] : []),
    ...linkItems,
    ...(can("users.factors:reset") ? [{ label: "Redefinir segundo fator", icon: <ShieldOffIcon />, onSelect: reset, danger: true }] : []),
    ...(can("users:suspend")
      ? [
          suspended
            ? { label: "Reativar conta", icon: <PlayCircleIcon />, onSelect: toggle }
            : { label: "Suspender conta", icon: <PauseCircleIcon />, onSelect: toggle, danger: true },
        ]
      : []),
    ...(can("users:delete") ? [{ label: "Excluir usuário…", icon: <Trash2Icon />, onSelect: () => setDeleting(true), danger: true }] : []),
  ];
  if (!actions.length) return null; // only looks
  return (
    <>
      <ActionError error={act.error ?? links.act.error} />
      <RowActions label={`Ações de ${user.email}`} actions={actions} disabled={act.busy || links.act.busy} className="size-9" />
      {renaming && <RenameUser user={user} onOpenChange={setRenaming} onDone={onDone} />}
      <UserDeleteDialog user={user} open={deleting} onOpenChange={setDeleting} act={act} onDone={() => navigate(href("users"))} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn("px-4 py-3", cardClass)}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 truncate text-base font-semibold">{value}</div>
    </div>
  );
}

function OverviewTab({ d, onOpenOrgs }: { d: Overview; onOpenOrgs: () => void }) {
  const apps = new Set(d.memberships.flatMap((m) => m.apps.map((a) => a.applicationId)));
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Organizações" value={String(d.memberships.length)} />
        <Stat label="Apps com acesso" value={String(apps.size)} />
        <Stat label="Segundo fator" value={secondFactor(d.factors)} />
        <Stat label="Último login" value={d.lastLoginAt ? when(d.lastLoginAt) : "nunca"} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Organizações</CardTitle>
          <Button variant="link" size="sm" onClick={onOpenOrgs}>
            Ver acesso
          </Button>
        </CardHeader>
        {d.memberships.length === 0 ? (
          <CardContent>
            <Empty>Não está em nenhuma organização.</Empty>
          </CardContent>
        ) : (
          <div className={cardListClass}>
            {d.memberships.map((m) => (
              <div key={m.memberId} className={cn("flex items-center justify-between gap-3", cardRowClass)}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar url={orgIcon({ id: m.orgId, iconUpdatedAt: m.orgIconUpdatedAt })} name={m.orgName} seed={m.orgId} size={28} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{m.orgName}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {ORG_ROLE_LABEL[m.orgRole]} · {m.apps.length} {m.apps.length === 1 ? "app" : "apps"}
                      {m.apps.some((a) => a.permissionIds.length) && " · com exceções"}
                    </div>
                  </div>
                </div>
                <Badge tone={statusTone(m.status)}>{STATUS_LABEL[m.status] ?? m.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/** One card per organization: role and status in the header, the app access editor (draft + Aplicar) below. */
function OrgsTab({ d, onChanged }: { d: Overview; onChanged: () => void }) {
  const { can } = usePermissions(null);
  return (
    <div className="grid gap-4">
      {can("members:invite") && (
        <div className="flex justify-end">
          <AddToOrg userId={d.user.id} memberOf={d.memberships.map((m) => m.orgId)} onDone={onChanged} />
        </div>
      )}
      {d.memberships.length === 0 && <Empty>Não está em nenhuma organização.</Empty>}
      {d.memberships.map((m) => (
        <OrgCard key={m.memberId} m={m} email={d.user.email} onChanged={onChanged} />
      ))}
    </div>
  );
}

function OrgCard({ m, email, onChanged }: { m: Membership; email: string; onChanged: () => void }) {
  const act = useAct();
  const p = { params: { path: { id: m.orgId } } };
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", p)), [m.orgId]);
  const appIds = (entitled.data ?? []).map((a) => a.id);
  const roles = useLoad(async (): Promise<RolesByApp> => {
    const all = await Promise.all(appIds.map((a) => unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: a } } }))));
    return Object.fromEntries(appIds.map((a, i) => [a, all[i] ?? []]));
  }, [appIds.join(",")]);
  const names = new Map(entitled.data?.map((a) => [a.id, a.name]));
  const remove = async () =>
    (await askConfirm(`Remover ${email} de ${m.orgName}? A pessoa perde o acesso aos aplicativos desta organização.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}", { params: { path: { id: m.orgId, memberId: m.memberId } } })),
      () => (notify("success", `Removido de ${m.orgName}.`), onChanged()),
    );
  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar url={orgIcon({ id: m.orgId, iconUpdatedAt: m.orgIconUpdatedAt })} name={m.orgName} seed={m.orgId} size={32} />
          <div className="min-w-0">
            <a href={href("orgs", m.orgId)} className="truncate font-semibold hover:underline">
              {m.orgName}
            </a>
            <div className="text-xs text-muted-foreground">Papel na organização: {ORG_ROLE_LABEL[m.orgRole]}</div>
          </div>
          <Badge tone={statusTone(m.status)}>{STATUS_LABEL[m.status] ?? m.status}</Badge>
        </div>
        <RowActions
          label={`Ações em ${m.orgName}`}
          disabled={act.busy}
          actions={[
            { label: "Abrir organização", icon: <ExternalLinkIcon />, onSelect: () => navigate(href("orgs", m.orgId)) },
            { label: "Remover da organização", icon: <UserMinusIcon />, danger: true, onSelect: remove },
          ]}
        />
      </CardHeader>
      <CardContent>
        <ActionError error={act.error} />
        <ErrorBanner error={entitled.error ?? roles.error} onRetry={() => (entitled.reload(), roles.reload())} />
        {entitled.loading || roles.loading ? (
          <Loading what="acesso" shape="lines" />
        ) : (
          <MemberAccess
            orgId={m.orgId}
            member={{ id: m.memberId }}
            appIds={appIds}
            appName={(a) => names.get(a) ?? a}
            roles={roles.data ?? {}}
          />
        )}
      </CardContent>
    </Card>
  );
}

/** Adds the person to another org directly (audited), without an invitation. */
function AddToOrg({ userId, memberOf, onDone }: { userId: string; memberOf: string[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [orgId, setOrgId] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const act = useAct();
  const orgs = useLoad(
    () =>
      open ? unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })).then((p) => p.items) : Promise.resolve(undefined),
    [open],
  );
  const choices = (orgs.data ?? []).filter((o) => !memberOf.includes(o.id));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    act.run(
      () => unwrap(client.POST("/admin/orgs/{id}/members", { params: { path: { id: orgId } }, body: { userId, orgRole } })),
      () => (setOpen(false), setOrgId(""), notify("success", "Adicionado à organização."), onDone()),
    );
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="default" onClick={() => setOpen(true)}>
        <PlusIcon />
        Adicionar a uma organização
      </Button>
      <DialogContent
        title="Adicionar a uma organização"
        description="Sem convite: a pessoa passa a ser membro na hora. Fica registrado na auditoria."
      >
        <form className="contents" onSubmit={submit}>
          <DialogBody>
            <Field label="Organização">
              {(id) => (
                <Select value={orgId} onValueChange={setOrgId}>
                  <SelectTrigger id={id}>
                    <SelectValue placeholder={choices.length ? "Escolha" : "Nenhuma organização disponível"} />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Papel na organização">
              {(id) => (
                <Select value={orgRole} onValueChange={(v) => setOrgRole(v as OrgRole)}>
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["MEMBER", "ADMIN", "OWNER"] as const).map((r) => (
                      <SelectItem key={r} value={r}>
                        {ORG_ROLE_LABEL[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <p className="text-xs text-muted-foreground">O acesso aos aplicativos se configura depois, no cartão da organização.</p>
            <FormErrorLine error={act.error ?? orgs.error} />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" disabled={act.busy || !orgId}>
              Adicionar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FactorRow({
  icon,
  title,
  hint,
  status,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  status: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center gap-3", cardRowClass)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-2 text-muted-foreground [&_svg]:size-4">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{hint}</div>
      </div>
      {status}
      {action}
    </div>
  );
}

function SecurityTab({ d, onChanged }: { d: Overview; onChanged: () => void }) {
  const act = useAct();
  const f = d.factors;
  type Factor = "passkeys" | "totp" | "recovery" | "google";
  /** clears only the chosen factors (all of them with no list); the person's sessions end either way */
  const clear = async (factors: Factor[] | undefined, question: string, done: string) => {
    if (!(await askConfirm(`${question} As sessões de ${d.user.email} serão encerradas. Confirme quem é a pessoa antes, fora do sistema.`)))
      return;
    act.run(
      () =>
        unwrap(client.POST("/admin/users/{id}/reset-factors", { params: { path: { id: d.user.id } }, body: factors ? { factors } : null })),
      () => (notify("success", done), onChanged()),
    );
  };
  const reset = () => clear(undefined, "Redefinir o segundo fator?", "Segundo fator redefinido.");
  const small = (label: string, onClick: () => void) => (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      disabled={act.busy}
      onClick={onClick}
    >
      {label}
    </Button>
  );
  return (
    <div className="grid gap-6">
      <ActionError error={act.error} />
      <section>
        <h2 className="mb-2 text-sm font-semibold">Formas de entrar</h2>
        <div className={cn(cardListClass, cardClass, "[&>:first-child]:rounded-t-[11px]")}>
          <FactorRow
            icon={<KeyRoundIcon />}
            action={
              f.passkeys > 0 && small("Remover", () => clear(["passkeys"], "Remover as chaves de acesso?", "Chaves de acesso removidas."))
            }
            title="Chaves de acesso"
            hint="Bloqueio de tela do dispositivo ou chave de segurança."
            status={
              f.passkeys > 0 ? (
                <Badge tone="success">
                  {f.passkeys} cadastrada{f.passkeys > 1 ? "s" : ""}
                </Badge>
              ) : (
                <Badge>Nenhuma</Badge>
              )
            }
          />
          <FactorRow
            icon={<SmartphoneIcon />}
            action={f.totp && small("Desativar", () => clear(["totp"], "Desativar o app autenticador?", "App autenticador desativado."))}
            title="App autenticador"
            hint="Código de 6 dígitos (Google Authenticator, 1Password...)."
            status={f.totp ? <Badge tone="success">Ativado</Badge> : <Badge>Não configurado</Badge>}
          />
          <FactorRow
            icon={<ListOrderedIcon />}
            action={
              f.recoveryCodes > 0 &&
              small("Invalidar", () => clear(["recovery"], "Invalidar os códigos de recuperação?", "Códigos de recuperação invalidados."))
            }
            title="Códigos de recuperação"
            hint="Para quando perder a chave e o app."
            status={
              <Badge tone={f.recoveryCodes === 0 ? "neutral" : f.recoveryCodes <= 3 ? "warning" : "success"}>
                {f.recoveryCodes} restantes
              </Badge>
            }
          />
          <FactorRow
            icon={<LinkIcon />}
            action={f.google && small("Desconectar", () => clear(["google"], "Desconectar o Google?", "Google desconectado."))}
            title="Google"
            hint={f.google ?? "Entrar com uma conta do Google."}
            status={f.google ? <Badge tone="success">Conectado</Badge> : <Badge>Não conectado</Badge>}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Conta criada em {when(d.user.createdAt)}.</p>
      </section>
      <section>
        <h2 className="mb-2 text-sm font-semibold text-destructive">Zona de perigo</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-destructive/40 bg-destructive-bg/40 px-4 py-3">
          <div className="min-w-0">
            <div className="font-medium">Redefinir segundo fator</div>
            <p className="text-sm text-muted-foreground">
              Apaga chaves de acesso, app autenticador e códigos de recuperação, desconecta o Google e encerra as sessões. Quem tiver a
              senha cadastra um novo.
            </p>
          </div>
          <Button
            variant="outline"
            className="border-destructive/60 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={reset}
            disabled={act.busy}
          >
            <ShieldOffIcon />
            Redefinir
          </Button>
        </div>
      </section>
    </div>
  );
}

/** Audit keys in Portuguese for this page; unknown ones show the key. */

function ActivityTab({ id }: { id: string }) {
  const ev = useLoad(() => unwrap(client.GET("/admin/users/{id}/activity", { params: { path: { id }, query: { limit: 30 } } })), [id]);
  if (ev.loading) return <Loading what="atividade" />;
  if (ev.error) return <ErrorBanner error={ev.error} onRetry={ev.reload} />;
  const items = ev.data?.items ?? [];
  if (!items.length) return <Empty>Nenhum evento.</Empty>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-44 text-center">Data</TableHead>
          <TableHead>Evento</TableHead>
          <TableHead>Origem</TableHead>
          <TableHead className="text-center">Autor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="text-center whitespace-nowrap text-muted-foreground tabular-nums">{when(e.at)}</TableCell>
            <TableCell className="whitespace-nowrap">
              {EVENT[e.action] ?? e.action}
              {EVENT[e.action] && <code className="ml-2 font-mono text-[11px] text-muted-foreground">{e.action}</code>}
            </TableCell>
            <TableCell className="text-muted-foreground">{originText(e.metadata) ?? "—"}</TableCell>
            <TableCell className="text-center text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                {e.actorAppId ? (
                  <AppIcon id={e.actorAppId} url={null} name={e.actorAppName ?? "?"} size={20} />
                ) : (
                  e.actorId &&
                  e.actorEmail && (
                    <Avatar url={userAvatar(e.actorId, e.actorAvatarUpdatedAt)} name={e.actorEmail} seed={e.actorId} size={20} round />
                  )
                )}
                {actorText(e)}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
