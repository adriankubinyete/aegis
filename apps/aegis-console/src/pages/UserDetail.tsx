import {
  Building2Icon,
  KeyRoundIcon,
  ListOrderedIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  PlusIcon,
  ShieldOffIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { AegisAccess, useAegis } from "@/components/aegis-access";
import { AppIcon } from "@/components/app-icon";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { KvRow } from "@/components/cards";
import { askConfirm } from "@/components/confirm-host";
import { DangerRow, DangerZone } from "@/components/danger-zone";
import { GoogleLogo } from "@/components/google-logo";
import { GroupName, WIDE_MODAL } from "@/components/group-parts";
import { usePasswordLinks } from "@/components/link-actions";
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { type RowAction, RowActions } from "@/components/row-actions";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { UserDeleteDialog } from "@/components/user-delete";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { plural } from "@/lib/chart";
import { actorText, EVENT } from "@/lib/events";
import { originText } from "@/lib/origin";
import { CanContext, usePermissions } from "@/lib/perms";
import { matches } from "@/lib/search";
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
  PageError,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";
import { type Member, MemberModal, type RolesByApp } from "./OrgDetail";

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
  // only the first load: a reload keeps the page (and an open modal) on screen
  if (o.loading && !o.data) return <Loading what="usuário" shape="page" />;
  if (isForbidden(o.error)) return <NoAccess what="este usuário" />;
  if (o.error || !o.data) return <PageError error={o.error} onRetry={o.reload} />;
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
                  <h1 className="min-w-0 text-xl font-semibold">
                    {can("users:update") ? (
                      <GroupName
                        name={d.user.name}
                        label="Nome"
                        max={120}
                        saved={() => "Nome alterado."}
                        inputClass="h-9 w-72 text-xl font-semibold"
                        save={(name) => unwrap(client.PATCH("/admin/users/{id}", { params: { path: { id } }, body: { name } }))}
                        onDone={o.reload}
                      />
                    ) : (
                      <span className="block truncate">{d.user.name}</span>
                    )}
                  </h1>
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
        <OverviewTab d={d} onOpenOrgs={() => setTab("orgs")} onDone={o.reload} />
      </TabsContent>
      <TabsContent value="orgs">
        <OrgsTab d={d} onChanged={o.reload} />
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

/** Someone else's name (one's own is changed on the Profile page). Mounted while open: it starts from the current name. */
function RenameUser({ user, onOpenChange, onDone }: { user: Overview["user"]; onOpenChange: (open: boolean) => void; onDone: () => void }) {
  const [name, setName] = useState(user.name);
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={`Renomear ${user.email}`}
      description="Os aplicativos recebem o nome novo no próximo login."
      submit={() => unwrap(client.PATCH("/admin/users/{id}", { params: { path: { id: user.id } }, body: { name } }))}
      onDone={() => (notify("success", "Nome alterado."), onDone())}
    >
      <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
    </FormDialog>
  );
}

/** Edit the data and the password links: behind one menu in the header (the heavy ones are in the danger zone). */
function AccountActions({ user, onDone }: { user: Overview["user"]; onDone: () => void }) {
  const links = usePasswordLinks();
  const { can } = usePermissions(null);
  const [renaming, setRenaming] = useState(false);
  const linkItems = can("users.password:reset") ? links.actions(user) : [];
  const actions: RowAction[] = [
    ...(can("users:update") ? [{ label: "Editar dados", icon: <PencilIcon />, onSelect: () => setRenaming(true) }] : []),
    ...linkItems,
  ];
  if (!actions.length) return null; // only looks
  return (
    <>
      <ActionError error={links.act.error} />
      <RowActions label={`Ações de ${user.email}`} actions={actions} disabled={links.act.busy} className="size-9" />
      {renaming && <RenameUser user={user} onOpenChange={setRenaming} onDone={onDone} />}
    </>
  );
}

/** Reset the second factor, suspend or reactivate, delete: each asks first. */
function UserDanger({ user, onDone }: { user: Overview["user"]; onDone: () => void }) {
  const act = useAct();
  const { can } = usePermissions(null);
  const [deleting, setDeleting] = useState(false);
  const suspended = user.status === "SUSPENDED";
  const p = { params: { path: { id: user.id } } };
  const toggle = async () => {
    if (
      !suspended &&
      !(await askConfirm(
        `Suspender a conta de ${user.email}? A pessoa não entra em nenhum aplicativo, de nenhuma organização, e as sessões dela são encerradas até reativar.`,
        { actionLabel: "Suspender", danger: true, icon: <PauseCircleIcon /> },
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
        { actionLabel: "Redefinir", danger: true, icon: <ShieldOffIcon /> },
      ))
    )
      return;
    act.run(
      () => unwrap(client.POST("/admin/users/{id}/reset-factors", { ...p, body: null })),
      () => (notify("success", "Segundo fator redefinido."), onDone()),
    );
  };
  const rows = [can("users.factors:reset"), can("users:suspend"), can("users:delete")];
  if (!rows.some(Boolean)) return null;
  return (
    <>
      <ActionError error={act.error} />
      <DangerZone>
        {rows[0] && (
          <DangerRow
            icon={<ShieldOffIcon aria-hidden />}
            title="Redefinir o segundo fator"
            text="Apaga as chaves de acesso, o app autenticador e os códigos de recuperação, e desconecta o Google."
            action={
              <Button variant="destructive" disabled={act.busy} onClick={reset}>
                Redefinir
              </Button>
            }
          />
        )}
        {rows[1] && (
          <DangerRow
            icon={suspended ? <PlayCircleIcon aria-hidden /> : <PauseCircleIcon aria-hidden />}
            title={suspended ? "Reativar a conta" : "Suspender a conta"}
            text={
              suspended
                ? "A pessoa volta a entrar nos aplicativos das organizações dela."
                : "A pessoa não entra em nenhum aplicativo e as sessões dela são encerradas até reativar."
            }
            action={
              <Button variant={suspended ? "default" : "destructive"} disabled={act.busy} onClick={toggle}>
                {suspended ? "Reativar" : "Suspender"}
              </Button>
            }
          />
        )}
        {rows[2] && (
          <DangerRow
            icon={<Trash2Icon aria-hidden />}
            title="Excluir este usuário"
            text="Apaga a conta e tira a pessoa de todas as organizações."
            action={
              <Button variant="danger" disabled={act.busy} onClick={() => setDeleting(true)}>
                Excluir usuário
              </Button>
            }
          />
        )}
      </DangerZone>
      <UserDeleteDialog user={user} open={deleting} onOpenChange={setDeleting} act={act} onDone={() => navigate(href("users"))} />
    </>
  );
}

/** The account at a glance, one line each, like the settings screens. */
function OverviewTab({ d, onOpenOrgs, onDone }: { d: Overview; onOpenOrgs: () => void; onDone: () => void }) {
  const { can } = usePermissions(null);
  const act = useAct();
  const apps = new Set(d.memberships.flatMap((m) => m.apps.map((a) => a.applicationId)));
  const verified = !!d.user.emailVerifiedAt;
  const mfa = secondFactor(d.factors);
  const verify = async () => {
    if (
      !(await askConfirm(
        `Marcar ${d.user.email} como verificado? Os aplicativos passam a confiar neste e-mail sem que a pessoa abra um link.`,
        { actionLabel: "Marcar" },
      ))
    )
      return;
    act.run(
      () => unwrap(client.POST("/admin/users/{id}/verify-email", { params: { path: { id: d.user.id } } })),
      () => (notify("success", "E-mail verificado."), onDone()),
    );
  };
  return (
    <div>
      <ActionError error={act.error} />
      <SettingsGroup title="Conta" kv>
        <KvRow
          label="E-mail"
          action={
            !verified &&
            can("users:update") &&
            d.user.email.includes("@") && (
              <Button size="sm" disabled={act.busy} onClick={verify}>
                Marcar como verificado
              </Button>
            )
          }
        >
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate">{d.user.email}</span>
            <Badge tone={verified ? "success" : "warning"}>{verified ? "Verificado" : "Não verificado"}</Badge>
          </span>
        </KvRow>
        <KvRow label="Segundo fator" help="As formas que a pessoa cadastrou para confirmar que é ela, além da senha.">
          <span className={mfa === "nenhum" ? "text-muted-foreground" : undefined}>{mfa}</span>
        </KvRow>
        <KvRow label="Último login">
          {d.lastLoginAt ? when(d.lastLoginAt) : <span className="text-muted-foreground">Nunca entrou</span>}
        </KvRow>
        <KvRow label="Conta criada">{when(d.user.createdAt)}</KvRow>
      </SettingsGroup>
      <SettingsGroup title="Acesso" kv>
        <KvRow
          label="Organizações"
          action={
            <Button size="sm" onClick={onOpenOrgs}>
              Ver
            </Button>
          }
        >
          {d.memberships.map((m) => m.orgName).join(", ") || <span className="text-muted-foreground">Não está em nenhuma organização</span>}
        </KvRow>
        <KvRow label="Aplicativos com acesso" help="Somando todas as organizações da pessoa.">
          <span className="tabular-nums">{apps.size}</span>
        </KvRow>
      </SettingsGroup>
      <UserDanger user={d.user} onDone={onDone} />
    </div>
  );
}

/** The person's organizations, one line each; a line opens the same modal as the org's member list. */
function OrgsTab({ d, onChanged }: { d: Overview; onChanged: () => void }) {
  const { can } = usePermissions(null);
  const [openId, setOpenId] = useState<string>();
  const open = d.memberships.find((m) => m.memberId === openId);
  const [q, setQ] = useState("");
  const shown = d.memberships.filter((m) => matches(q, m.orgName));
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput value={q} onChange={setQ} shortcut label="Buscar organizações" placeholder="Buscar organizações..." />
        {can("members:invite") && <AddToOrg userId={d.user.id} memberOf={d.memberships.map((m) => m.orgId)} onDone={onChanged} />}
      </div>
      {d.memberships.length === 0 ? (
        <Empty icon={<Building2Icon />}>Não está em nenhuma organização</Empty>
      ) : shown.length === 0 ? (
        <Empty icon={<Building2Icon />}>Nenhuma organização com "{q}"</Empty>
      ) : (
        <ul className={cn(cardClass, "overflow-hidden")}>
          {shown.map((m) => (
            <SettingsRow
              key={m.memberId}
              avatar={
                <Avatar url={orgIcon({ id: m.orgId, iconUpdatedAt: m.orgIconUpdatedAt })} name={m.orgName} seed={m.orgId} size={32} />
              }
              title={m.orgName}
              hint={`${ORG_ROLE_LABEL[m.orgRole]} · ${m.apps.length} ${m.apps.length === 1 ? "aplicativo" : "aplicativos"}`}
              tone={m.status === "ACTIVE" ? undefined : "warning"}
              action={
                <span className="flex items-center gap-2">
                  {m.apps.some((a) => a.permissionIds.length) && (
                    <Badge tone="warning" dot={false}>
                      exceções
                    </Badge>
                  )}
                  {m.status !== "ACTIVE" && <Badge tone="error">{STATUS_LABEL[m.status] ?? m.status}</Badge>}
                </span>
              }
              onToggle={() => setOpenId(m.memberId)}
            />
          ))}
        </ul>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(undefined)}>
        {open && <OrgMemberDialog key={open.memberId} m={open} user={d.user} onChanged={onChanged} onGone={() => setOpenId(undefined)} />}
      </Dialog>
    </div>
  );
}

/** One organization of this person, in the member modal of that org (its permissions, apps and roles). */
function OrgMemberDialog({
  m,
  user,
  onChanged,
  onGone,
}: {
  m: Membership;
  user: Overview["user"];
  onChanged: () => void;
  onGone: () => void;
}) {
  const { can } = usePermissions(m.orgId);
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", { params: { path: { id: m.orgId } } })), [m.orgId]);
  const appIds = (entitled.data ?? []).map((a) => a.id);
  const roles = useLoad(async (): Promise<RolesByApp> => {
    const all = await Promise.all(appIds.map((a) => unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: a } } }))));
    return Object.fromEntries(appIds.map((a, i) => [a, all[i] ?? []]));
  }, [appIds.join(",")]);
  const names = new Map(entitled.data?.map((a) => [a.id, a.name]));
  const member: Member = {
    id: m.memberId,
    orgId: m.orgId,
    userId: user.id,
    email: user.email,
    name: user.name,
    avatarUpdatedAt: user.avatarUpdatedAt,
    orgRole: m.orgRole,
    status: m.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
  };
  return (
    <CanContext.Provider value={can}>
      <DialogContent
        icon={<Avatar url={orgIcon({ id: m.orgId, iconUpdatedAt: m.orgIconUpdatedAt })} name={m.orgName} seed={m.orgId} size={36} />}
        title={
          <a href={href("orgs", m.orgId)} className="hover:underline">
            {m.orgName}
          </a>
        }
        subtitle={`${user.name || user.email} nesta organização`}
        className={WIDE_MODAL}
      >
        <DialogBody>
          <ErrorBanner error={entitled.error ?? roles.error} onRetry={() => (entitled.reload(), roles.reload())} />
          {(entitled.loading || roles.loading) && !roles.data ? (
            <Loading what="acesso" shape="lines" />
          ) : (
            <MemberModal
              orgId={m.orgId}
              m={member}
              reload={onChanged}
              onAccess={onChanged}
              onGone={onGone}
              appIds={appIds}
              appName={(a) => names.get(a) ?? a}
              roles={roles.data ?? {}}
            />
          )}
        </DialogBody>
      </DialogContent>
    </CanContext.Provider>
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
      <DialogContent title="Adicionar a uma organização" description="Sem convite, a pessoa passa a ser membro na hora.">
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
  /** `what` completes the button's name, for who does not see the row */
  const small = (label: string, what: string, onClick: () => void) => (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      disabled={act.busy}
      aria-label={`${label} ${what}`}
      onClick={onClick}
    >
      {label}
    </Button>
  );
  return (
    <div className="max-w-3xl">
      <ActionError error={act.error} />
      <SettingsGroup title="Formas de entrar" description="O que esta pessoa cadastrou para entrar na conta.">
        <SettingsRow
          icon={<KeyRoundIcon />}
          title="Chaves de acesso"
          tone={f.passkeys ? "success" : "neutral"}
          hint={f.passkeys ? plural(f.passkeys, "cadastrada", "cadastradas") : "Nenhuma"}
          action={
            f.passkeys > 0 &&
            small("Remover", "as chaves de acesso", () =>
              clear(["passkeys"], "Remover as chaves de acesso?", "Chaves de acesso removidas."),
            )
          }
        />
        <SettingsRow
          icon={<SmartphoneIcon />}
          title="App autenticador"
          tone={f.totp ? "success" : "neutral"}
          hint={f.totp ? "Ligado" : "Desligado"}
          action={
            f.totp &&
            small("Desativar", "o app autenticador", () => clear(["totp"], "Desativar o app autenticador?", "App autenticador desativado."))
          }
        />
        <SettingsRow
          icon={<ListOrderedIcon />}
          title="Códigos de recuperação"
          tone={f.recoveryCodes === 0 ? "neutral" : f.recoveryCodes <= 3 ? "warning" : "success"}
          hint={f.recoveryCodes ? plural(f.recoveryCodes, "restante", "restantes") : "Nenhum"}
          action={
            f.recoveryCodes > 0 &&
            small("Invalidar", "os códigos de recuperação", () =>
              clear(["recovery"], "Invalidar os códigos de recuperação?", "Códigos de recuperação invalidados."),
            )
          }
        />
        <SettingsRow
          icon={<GoogleLogo />}
          title="Google"
          tone={f.google ? "success" : "neutral"}
          hint={f.google ? `Conectado: ${f.google}` : "Desconectado"}
          action={f.google && small("Desconectar", "o Google", () => clear(["google"], "Desconectar o Google?", "Google desconectado."))}
        />
      </SettingsGroup>
      <p className="mt-2 px-4 text-xs text-muted-foreground">Conta criada em {when(d.user.createdAt)}.</p>
      <section className="mt-10">
        <h2 className="mb-4 px-4 text-base font-semibold text-destructive">Zona de perigo</h2>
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
