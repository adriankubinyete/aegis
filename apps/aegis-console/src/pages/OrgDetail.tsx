import {
  CheckIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  MailIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  ShieldIcon,
  Trash2Icon,
  UserIcon,
  UserMinusIcon,
  UsersIcon,
} from "lucide-react";
import type * as React from "react";
import { useEffect, useId, useState } from "react";
import { SmallTitle } from "@/components/access-parts";
import { AppIcon } from "@/components/app-icon";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { Stat } from "@/components/cards";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { askConfirm } from "@/components/confirm-host";
import { activeCount, type FilterField, FilterMenu, type Filters } from "@/components/filter-menu";
import { type Delivery, DeliveryField, INVITE_LINK, useInviteActions } from "@/components/link-actions";
import { announceLink } from "@/components/link-host";
import { ListCount, LoadMore } from "@/components/load-more";
import { type Attention, activeFilters, type MemberFilter, MemberFilters } from "@/components/member-filters";
import { OrgDeleteDialog } from "@/components/org-delete";
import { type AppChoice, InviteGroups, MemberGroups, type OrgGroup, OrgGroups } from "@/components/org-groups";
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { PendingBar } from "@/components/pending-bar";
import { type RowAction, RowActions } from "@/components/row-actions";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { useMail } from "@/lib/mail";
import { resourceTree, setMany } from "@/lib/matrix";
import { usePagedList } from "@/lib/paged";
import { type Can, CanContext, useCan, usePermissions } from "@/lib/perms";
import { matches, useDebounced } from "@/lib/search";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { navigate, useLeaveGuard } from "../router";
import {
  ActionError,
  Check,
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  isForbidden,
  ListState,
  Loading,
  LockedTip,
  NoAccess,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
type Member = Res<"/admin/orgs/{id}/members", "get">["items"][number];
type OrgRole = Member["orgRole"];
const ORG_ROLES: OrgRole[] = ["OWNER", "ADMIN", "MEMBER"];
const ORG_ROLE_LABEL: Record<OrgRole, string> = { OWNER: "Dono", ADMIN: "Administrador", MEMBER: "Membro" };
const ORG_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };
const MEMBER_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
export type RolesByApp = Record<string, Role[]>;

/** Mounted while open: it starts from the current name. */
function EditOrg({ id, name, onClose, onDone }: { id: string; name: string; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState(name);
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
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

type AccessPath = { params: { path: { id: string; memberId: string; appId: string } } };

/** Saves a member's access to one app: access off removes the record (roles and exceptions with it). */
async function saveAccess(
  path: AccessPath,
  d: {
    access: boolean;
    hasAccess: boolean;
    accessDiff: number;
    roleDiff: number;
    grantDiff: number;
    roleIds: string[];
    permissionIds: string[];
  },
) {
  if (!d.access) {
    if (d.hasAccess) await unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}/apps/{appId}", path));
    return;
  }
  if (d.roleDiff || d.accessDiff)
    await unwrap(client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}", { ...path, body: { roleIds: d.roleIds } }));
  if (d.grantDiff)
    await unwrap(
      client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}/permissions", { ...path, body: { permissionIds: d.permissionIds } }),
    );
}

/** For each permission, the selected roles that already give it. */
function viaRoles(roles: Role[], sel: Set<string>) {
  const via = new Map<string, string[]>();
  for (const r of roles.filter((x) => sel.has(x.id))) for (const p of r.permissionIds) via.set(p, [...(via.get(p) ?? []), r.name]);
  return via;
}

/** A member's roles in one app as toggle pills: on = highlighted with ✓, a pending change = dashed outline. */
function RolePills({
  roles,
  sel,
  current,
  busy,
  appName,
  onToggle,
}: {
  roles: Role[];
  sel: Set<string>;
  current: string[];
  busy: boolean;
  appName: string;
  onToggle: (roleId: string, on: boolean) => void;
}) {
  if (roles.length === 0) return <p className="text-sm text-muted-foreground">Este aplicativo não tem papéis.</p>;
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0" aria-label={`Papéis em ${appName}`}>
      {roles.map((r) => {
        const on = sel.has(r.id);
        return (
          <button
            key={r.id}
            type="button"
            aria-pressed={on}
            disabled={busy}
            onClick={() => onToggle(r.id, !on)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors disabled:opacity-50",
              on
                ? "border-link/60 bg-link/12 text-link"
                : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground",
              on !== current.includes(r.id) && "outline-2 outline-offset-1 outline-warn/70 outline-dashed",
            )}
          >
            {on && <CheckIcon className="size-3.5" />}
            {r.name}
          </button>
        );
      })}
    </fieldset>
  );
}

/**
 * The member's exceptions in one app: a collapsible row ("Exceções · 2") under the roles. Open, one line per resource
 * with its actions as toggle chips; what a selected role already gives is shown checked and dimmed ("via …").
 */
function GrantsBox({
  perms,
  via,
  grants,
  currentGrants,
  setGrants,
  busy,
  open,
  onToggle,
}: {
  perms: { id: string; key: string; resource: string; action: string }[];
  via: Map<string, string[]>;
  grants: Set<string>;
  currentGrants: string[];
  setGrants: (f: (x: Set<string>) => Set<string>) => void;
  busy: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const [q, setQ] = useState("");
  if (perms.length === 0) return null;
  const rows = resourceTree(perms)
    .filter((n) => n.perms.length > 0)
    .map((n) => ({ path: n.path, perms: n.perms.filter((p) => matches(q, p.key)) }))
    .filter((n) => n.perms.length > 0);
  return (
    <div className="mt-3 border-t pt-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronRightIcon className={cn("size-3.5 transition-transform duration-150", open && "rotate-90")} />
        <span className="font-medium">Exceções</span>
        {grants.size > 0 && (
          <Badge tone="warning" dot={false}>
            {grants.size}
          </Badge>
        )}
        <span className="ml-auto">permissões além dos papéis</span>
      </button>
      {open && (
        <div className="mt-2 grid gap-2">
          {perms.length > 12 && (
            <SearchInput value={q} onChange={setQ} placeholder="Buscar permissão" label="Buscar permissão" className="w-full" />
          )}
          <div className="grid gap-1.5">
            {rows.map((n) => (
              <div key={n.path} className="grid items-start gap-x-3 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <span className="truncate pt-1 font-mono text-xs text-muted-foreground" title={n.path}>
                  {n.path}
                </span>
                <div className="flex flex-wrap gap-1">
                  {n.perms.map((p) => {
                    const inherited = via.get(p.id);
                    const on = !!inherited || grants.has(p.id);
                    const changed = grants.has(p.id) !== currentGrants.includes(p.id);
                    const chip = (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        aria-label={`Exceção: ${p.key}`}
                        disabled={!!inherited || busy}
                        onClick={() => setGrants((x) => setMany(x, [p.id], !grants.has(p.id)))}
                        className={cn(
                          "inline-flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-[11px] transition-colors",
                          inherited
                            ? "border-transparent bg-foreground/6 text-muted-foreground"
                            : on
                              ? "border-warn/50 bg-warn/12 text-warn"
                              : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground",
                          changed && "outline-2 outline-offset-1 outline-warn/70 outline-dashed",
                        )}
                      >
                        {on && <CheckIcon className="size-3" />}
                        {p.action}
                      </button>
                    );
                    return inherited ? (
                      <Tip key={p.id} text={`Já vem por ${inherited.join(", ")}`}>
                        <span className="inline-flex">{chip}</span>
                      </Tip>
                    ) : (
                      chip
                    );
                  })}
                </div>
              </div>
            ))}
            {rows.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma permissão com “{q}”.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * One app in a member's access: roles, and direct permission grants (exceptions on top of the roles). Both are a local
 * draft; "Aplicar" saves what changed (roles, then grants: one audit event each). Grants need access.grants:manage.
 */
function AppRoles({
  orgId,
  member,
  appId,
  appName,
  roles,
  current,
  currentGrants,
  hasAccess,
  viaGroups,
  onSaved,
}: {
  orgId: string;
  member: { id: string };
  appId: string;
  appName: string;
  roles: Role[];
  current: string[];
  currentGrants: string[];
  /** given to this person, outside the groups (the org being entitled is not enough to sign in) */
  hasAccess: boolean;
  /** the groups that already open it for this person */
  viaGroups: { name: string; roleIds: string[] }[];
  onSaved: () => void;
}) {
  const perms = useLoad(() => unwrap(client.GET("/admin/apps/{id}/permissions", { params: { path: { id: appId } } })), [appId]);
  const [sel, setSel] = useState(new Set(current));
  const [grants, setGrants] = useState(new Set(currentGrants));
  const [grantsOpen, setGrantsOpen] = useState(false);
  const [access, setAccess] = useState(hasAccess);
  useEffect(() => setAccess(hasAccess), [hasAccess]);
  // a new server state (after saving or reloading) resets the draft; keyed on the content, not the array
  const curKey = sameKey(current);
  const grantKey = sameKey(currentGrants);
  useEffect(() => setSel(fromKey(curKey)), [curKey]);
  useEffect(() => setGrants(fromKey(grantKey)), [grantKey]);
  const act = useAct();
  const roleDiff = roles.filter((r) => sel.has(r.id) !== current.includes(r.id)).length;
  const grantDiff = (perms.data ?? []).filter((p) => grants.has(p.id) !== currentGrants.includes(p.id)).length;
  const accessDiff = access !== hasAccess ? 1 : 0;
  const pending = accessDiff + (access ? roleDiff + grantDiff : 0);
  useLeaveGuard(pending > 0);
  const path = { params: { path: { id: orgId, memberId: member.id, appId } } };
  const save = () =>
    act.run(
      () => saveAccess(path, { access, hasAccess, accessDiff, roleDiff, grantDiff, roleIds: [...sel], permissionIds: [...grants] }),
      () => (notify("success", access ? `Acesso a ${appName} aplicado.` : `Acesso a ${appName} removido.`), onSaved()),
    );
  // what the selected roles already give, and through which role (shown greyed, not editable)
  const via = viaRoles(roles, new Set([...sel, ...viaGroups.flatMap((g) => g.roleIds)]));
  const summary = [
    `${sel.size} ${sel.size === 1 ? "papel" : "papéis"}`,
    currentGrants.length > 0 && `${currentGrants.length} ${currentGrants.length === 1 ? "exceção" : "exceções"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={cn("rounded-lg border p-3 transition-colors duration-100", access ? "bg-surface-2/50" : "bg-transparent")}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{appName}</div>
          <div className="text-xs text-muted-foreground">{access ? summary : viaGroups.length ? "já entra pelo grupo" : "sem acesso"}</div>
        </div>
        <Switch checked={access} onCheckedChange={setAccess} disabled={act.busy} aria-label={`Acesso a ${appName}`} />
      </div>
      {access && (
        <div className="mt-3">
          <ActionError error={act.error} />
          <RolePills
            roles={roles}
            sel={sel}
            current={current}
            busy={act.busy}
            appName={appName}
            onToggle={(id, on) => setSel((x) => setMany(x, [id], on))}
          />
          <GrantsBox
            perms={perms.data ?? []}
            via={via}
            grants={grants}
            currentGrants={currentGrants}
            setGrants={setGrants}
            busy={act.busy}
            open={grantsOpen}
            onToggle={() => setGrantsOpen((o) => !o)}
          />
        </div>
      )}
      <PendingBar
        count={pending}
        busy={act.busy}
        onApply={save}
        onDiscard={() => (setSel(new Set(current)), setGrants(new Set(currentGrants)), setAccess(hasAccess))}
      />
    </div>
  );
}

export function MemberAccess({
  orgId,
  member,
  appIds,
  appName,
  roles,
  pickGroups = true,
  onChange,
}: {
  orgId: string;
  member: { id: string };
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  /** false: one application on screen, so the groups are shown but not chosen */
  pickGroups?: boolean;
  /** after a save (e.g. a list of apps that shows who has access) */
  onChange?: () => void;
}) {
  const cur = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members/{memberId}/apps", { params: { path: { id: orgId, memberId: member.id } } })),
    [orgId, member.id],
  );
  const saved = () => (cur.reload(), onChange?.());
  if (cur.loading && !cur.data) return <Loading what="acesso" shape="lines" />;
  if (cur.error || !cur.data) return <ErrorBanner error={cur.error} onRetry={cur.reload} />;
  if (appIds.length === 0) return <Empty>A organização não tem acesso liberado a nenhum aplicativo.</Empty>;
  return (
    <div className="grid gap-2">
      <MemberGroups
        orgId={orgId}
        memberId={member.id}
        access={cur.data}
        apps={appIds.map((a) => ({ id: a, name: appName(a), iconUrl: null, roles: roles[a] ?? [] }))}
        pick={pickGroups}
        onChange={saved}
      />
      {cur.data
        .filter((x) => x.suspendedByApp)
        .map((x) => (
          <p key={x.applicationId} className="rounded-lg border bg-surface-2 px-3 py-2 text-xs text-muted-foreground">
            {appName(x.applicationId)} suspendeu esta pessoa: ela não entra nele até o próprio aplicativo reativar.
          </p>
        ))}
      {appIds.map((a) => {
        const mine = cur.data?.find((x) => x.applicationId === a);
        return (
          <AppRoles
            key={a}
            orgId={orgId}
            member={member}
            appId={a}
            appName={appName(a)}
            roles={roles[a] ?? []}
            current={mine?.roleIds ?? []}
            currentGrants={mine?.permissionIds ?? []}
            hasAccess={!!mine?.direct}
            viaGroups={mine?.groups ?? []}
            onSaved={saved}
          />
        );
      })}
    </div>
  );
}

/**
 * App roles in the invitation: optional, so collapsed ("+ Acesso extra, fora dos grupos"); with many apps a search filters
 * them. Access per app can also be set later in the member's panel.
 */
function InviteAppRoles({
  appIds,
  appName,
  roles,
  sel,
  setSel,
  hasGroups,
}: {
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  sel: string[];
  setSel: (f: (s: string[]) => string[]) => void;
  hasGroups: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const withRoles = appIds.filter((a) => (roles[a] ?? []).length > 0);
  if (!withRoles.length) return null;
  if (!open)
    return (
      <button type="button" className="w-max text-sm text-link hover:underline" onClick={() => setOpen(true)}>
        + {hasGroups ? "Acesso extra, fora dos grupos" : "Papéis nos aplicativos"}
        {sel.length ? ` (${sel.length})` : ""}
      </button>
    );
  const shown = withRoles.filter((a) => matches(q, appName(a), ...(roles[a] ?? []).map((r) => r.name)));
  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Papéis nos aplicativos (opcional)</span>
        {withRoles.length > 4 && (
          <SearchInput value={q} onChange={setQ} label="Buscar aplicativos" placeholder="Buscar app..." className="w-44" />
        )}
      </div>
      <div className="grid max-h-56 gap-3 overflow-y-auto">
        {shown.map((a) => (
          <fieldset key={a} className="m-0 border-0 p-0">
            <legend className="mb-1 text-xs font-medium">{appName(a)}</legend>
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
        {!shown.length && <p className="text-sm text-muted-foreground">Nenhum app para “{q}”.</p>}
      </div>
    </div>
  );
}

/**
 * Who may invite and see every user in Aegis links an existing account to this org right away: no invitation, no wait.
 */
function AddExisting({
  orgId,
  memberUserIds,
  onDone,
  wide,
}: {
  orgId: string;
  memberUserIds: Set<string>;
  onDone: () => void;
  wide?: boolean;
}) {
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const search = useDebounced(q.trim());
  // the server searches every user (not only the newest page); members of this org are left out here
  const users = useLoad(
    () => unwrap(client.GET("/admin/users", { params: { query: { limit: 50, q: search || undefined } } })).then((p) => p.items),
    [search],
  );
  const candidates = (users.data ?? []).filter((u) => !memberUserIds.has(u.id)).slice(0, 8);
  const picked = users.data?.find((u) => u.id === userId);
  return (
    <FormDialog
      trigger="Adicionar existente"
      triggerClassName={wide ? "w-full" : undefined}
      title="Adicionar usuário existente"
      description="Vincula agora uma conta que já existe, sem convite. Os papéis nos aplicativos se escolhem depois, no painel do membro."
      submitLabel="Adicionar"
      submit={async () => {
        if (!userId) throw new Error("Escolha o usuário.");
        await unwrap(client.POST("/admin/orgs/{id}/members", { params: { path: { id: orgId } }, body: { userId, orgRole } }));
        notify("success", `${picked?.email ?? "Usuário"} adicionado.`);
      }}
      onDone={() => (setQ(""), setUserId(""), setOrgRole("MEMBER"), onDone())}
    >
      <SearchInput value={q} onChange={setQ} label="Buscar usuário" placeholder="Buscar por nome ou e-mail..." className="w-full" />
      <div role="listbox" aria-label="Usuários" className="grid max-h-56 gap-0.5 overflow-y-auto rounded-lg border p-1">
        {candidates.map((u) => (
          <button
            key={u.id}
            type="button"
            role="option"
            aria-selected={u.id === userId}
            onClick={() => setUserId(u.id)}
            className={cn(
              "flex items-baseline justify-between gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-surface-2",
              u.id === userId && "bg-link/12 text-link hover:bg-link/12",
            )}
          >
            <span className="truncate text-sm font-medium">{u.email}</span>
            <span className="truncate text-xs text-muted-foreground">{u.name}</span>
          </button>
        ))}
        {!candidates.length && (
          <p className="px-2.5 py-3 text-sm text-muted-foreground">
            {users.loading ? "Carregando..." : "Nenhum usuário fora desta organização."}
          </p>
        )}
      </div>
      <Field label="Papel na organização" name="orgRole">
        {(id) => (
          <Select value={orgRole} onValueChange={(v) => setOrgRole(v as OrgRole)}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MEMBER">Membro</SelectItem>
              <SelectItem value="ADMIN">Administrador</SelectItem>
              <SelectItem value="OWNER">Dono</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
    </FormDialog>
  );
}

function Invite({
  orgId,
  appIds,
  appName,
  roles,
  groups,
  onDone,
  wide,
}: {
  orgId: string;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  groups: OrgGroup[];
  onDone: () => void;
  wide?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const [sel, setSel] = useState<string[]>([]);
  const [inGroups, setInGroups] = useState<string[]>([]);
  const mail = useMail();
  const [chosen, setDelivery] = useState<Delivery | null>(null);
  const delivery = chosen === "link" || !mail ? "link" : "email";
  return (
    <FormDialog
      trigger="Convidar membro"
      triggerClassName={wide ? "w-full" : undefined}
      create
      title="Convidar membro"
      submitLabel={delivery === "email" ? "Enviar convite" : "Criar convite"}
      submit={async () => {
        const r = await unwrap(
          client.POST("/admin/orgs/{id}/invitations", {
            params: { path: { id: orgId } },
            body: { email, orgRole, roleIds: sel, groupIds: inGroups, delivery },
          }),
        );
        announceLink(r, r.email, { ...INVITE_LINK, asked: delivery === "email" });
      }}
      onDone={() => (setEmail(""), setSel([]), setInGroups([]), setDelivery(null), onDone())}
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
        <Select value={orgRole} onValueChange={(v) => setOrgRole(v as OrgRole)}>
          <SelectTrigger id="inv-role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORG_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ORG_ROLE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <InviteGroups
        groups={groups}
        apps={appIds.map((a) => ({ id: a, name: appName(a), iconUrl: null, roles: roles[a] ?? [] }))}
        value={inGroups}
        onChange={setInGroups}
      />
      <InviteAppRoles appIds={appIds} appName={appName} roles={roles} sel={sel} setSel={setSel} hasGroups={groups.length > 0} />
      <DeliveryField value={delivery} onChange={setDelivery} />
    </FormDialog>
  );
}

type Org = Res<"/admin/orgs/{id}", "get">;

/** Edit, suspend or reactivate, delete: behind one "⋯" in the header, the heavy ones last and in red. */
function OrgActions({ org: o, act, reload }: { org: Org; act: ReturnType<typeof useAct>; reload: () => void }) {
  const can = useCan();
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const p = { params: { path: { id: o.id } } };
  const suspended = o.status === "SUSPENDED";
  const toggle = async () => {
    // suspending stops every member of the org at once: it asks first (reactivating does not)
    if (
      !suspended &&
      !(await askConfirm(
        `Suspender ${o.name}? Ninguém da organização entra nos aplicativos e as sessões dos membros são encerradas até reativar.`,
      ))
    )
      return;
    act.run(() => unwrap(suspended ? client.POST("/admin/orgs/{id}/unsuspend", p) : client.POST("/admin/orgs/{id}/suspend", p)), reload);
  };
  const actions: RowAction[] = [
    ...(can("orgs:update") ? [{ label: "Editar dados", icon: <PencilIcon />, onSelect: () => setOpen("edit") }] : []),
    ...(can("orgs:suspend")
      ? [
          suspended
            ? { label: "Reativar", icon: <PlayCircleIcon />, onSelect: toggle }
            : { label: "Suspender", icon: <PauseCircleIcon />, onSelect: toggle, danger: true },
          { label: "Excluir", icon: <Trash2Icon />, onSelect: () => setOpen("delete"), danger: true },
        ]
      : []),
  ];
  if (!actions.length) return null;
  return (
    <>
      <RowActions label={`Ações de ${o.name}`} actions={actions} disabled={act.busy} className="size-9" />
      {open === "edit" && <EditOrg id={o.id} name={o.name} onClose={() => setOpen(null)} onDone={reload} />}
      <OrgDeleteDialog
        org={o}
        open={open === "delete"}
        onOpenChange={(v) => setOpen(v ? "delete" : null)}
        onDone={() => navigate(href("orgs"))}
      />
    </>
  );
}
/** Name, status, suspend toggle, facts and MFA policy of one organization. */
function OrgHeader({ org: o, act, reload }: { org: Org; act: ReturnType<typeof useAct>; reload: () => void }) {
  const can = useCan();
  const id = o.id;
  const p = { params: { path: { id } } };
  const suspended = o.status === "SUSPENDED";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {can("orgs:update") ? (
          <AvatarEditor
            url={orgIcon(o)}
            name={o.name}
            seed={o.id}
            upload={(image) => unwrap(client.PUT("/admin/orgs/{id}/icon", { ...p, body: { image } }))}
            remove={() => unwrap(client.DELETE("/admin/orgs/{id}/icon", p))}
            onDone={reload}
          />
        ) : (
          <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={44} />
        )}
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-xl font-semibold">{o.name}</h1>
            <Badge tone={suspended ? "error" : "success"}>{ORG_STATUS_LABEL[o.status] ?? o.status}</Badge>
          </div>
          <div className="truncate font-mono text-xs text-muted-foreground">{o.slug}</div>
        </div>
      </div>
      <OrgActions org={o} act={act} reload={reload} />
    </div>
  );
}

/** The overview tab: the numbers that matter (each opens its tab), the org's facts, and its sign-in policy. */
/** A number on the overview that opens its tab. */
function StatLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className="rounded-xl text-left focus-visible:outline-2 focus-visible:outline-ring [&>div]:transition-colors [&>div]:duration-100 hover:[&>div]:bg-surface-2"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function OrgSettings({
  org: o,
  act,
  reload,
  counts,
  onOpen,
}: {
  org: Org;
  act: ReturnType<typeof useAct>;
  reload: () => void;
  counts: { members?: number; apps?: number; admins?: number; invites?: number };
  onOpen: (tab: string) => void;
}) {
  const can = useCan();
  const canUpdate = can("orgs:update");
  const mfaId = useId();
  const p = { params: { path: { id: o.id } } };
  const rows: [string, React.ReactNode][] = [
    [
      "Slug",
      <code key="s" className="font-mono text-xs">
        {o.slug}
      </code>,
    ],
    [
      "Status",
      <Badge key="st" variant={o.status === "SUSPENDED" ? "destructive" : "outline"}>
        {ORG_STATUS_LABEL[o.status] ?? o.status}
      </Badge>,
    ],
    ["Criada em", when(o.createdAt)],
  ];
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
        <StatLink onClick={() => onOpen("members")}>
          <Stat icon={<UsersIcon />} label="Membros" value={counts.members} />
        </StatLink>
        <StatLink onClick={() => onOpen("members")}>
          <Stat icon={<ShieldIcon />} label="Administradores" value={counts.admins} />
        </StatLink>
        {can("members:invite") && (
          <StatLink onClick={() => onOpen("invites")}>
            <Stat icon={<MailIcon />} label="Convites pendentes" value={counts.invites} />
          </StatLink>
        )}
        {can("catalog:read") && (
          <StatLink onClick={() => onOpen("apps")}>
            <Stat icon={<LayoutGridIcon />} label="Aplicativos liberados" value={counts.apps} />
          </StatLink>
        )}
      </div>
      <div className="mt-4 max-w-3xl">
        <SettingsGroup title="Detalhes">
          {rows.map(([k, v]) => (
            <SettingsRow key={k} title={k} action={<span className="text-muted-foreground">{v}</span>} />
          ))}
        </SettingsGroup>
        <SettingsGroup title="Entrada">
          <SettingsRow
            title="Exigir segundo fator de todos os membros"
            labelFor={mfaId}
            hint="Vale para entrar em qualquer aplicativo desta organização."
            action={
              <span className="flex items-center gap-2">
                {!canUpdate && <LockedTip reason="Você não tem a permissão de mudar a organização (orgs:update)." />}
                <Switch
                  id={mfaId}
                  checked={o.requireMfa}
                  disabled={act.busy || !canUpdate}
                  onCheckedChange={(v) =>
                    act.run(() => unwrap(client.PATCH("/admin/orgs/{id}", { ...p, body: { requireMfa: v } })), reload)
                  }
                />
              </span>
            }
          />
        </SettingsGroup>
      </div>
    </div>
  );
}

/** Pending and accepted invitations of an org, with the invite dialog. */
/** Where an invitation stands: accepted, expired or still waiting (and until when). */
function inviteState(i: { acceptedAt: string | null; revokedAt: string | null; expiresAt: string }) {
  if (i.acceptedAt) return { label: "Aceito", tone: "success" as const, when: `aceito em ${when(i.acceptedAt)}` };
  if (i.revokedAt) return { label: "Cancelado", tone: "neutral" as const, when: `cancelado em ${when(i.revokedAt)}` };
  if (Date.parse(i.expiresAt) < Date.now()) return { label: "Expirado", tone: "neutral" as const, when: `expirou em ${when(i.expiresAt)}` };
  return { label: "Pendente", tone: "warning" as const, when: `expira em ${when(i.expiresAt)}` };
}

/** the groups by name, then how many roles besides them */
function inviteGives(i: { roleIds: string[]; groupIds: string[] }, groups: OrgGroup[]) {
  const roles = i.roleIds.length && `${i.roleIds.length} ${i.roleIds.length === 1 ? "papel" : "papéis"}`;
  const names = i.groupIds.map((id) => groups.find((g) => g.id === id)?.name ?? "grupo excluído");
  return [...names, roles].filter(Boolean).join(", ") || "nenhum acesso";
}

const INVITE_FILTERS: FilterField[] = [
  {
    key: "state",
    label: "Situação",
    all: "Todas as situações",
    options: [
      ["pending", "Pendente"],
      ["accepted", "Aceito"],
      ["expired", "Expirado"],
      ["canceled", "Cancelado"],
    ],
  },
];

/**
 * The org's invitations: a short note and the invite button on one line, then the table (search by e-mail, filter by
 * state, pending first by default), 50 at a time as it scrolls, with the count on top and at the bottom.
 */
function Invitations({
  orgId,
  appIds,
  appName,
  roles,
  groups,
  onChanged,
  first = "pending",
}: {
  orgId: string;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  groups: OrgGroup[];
  /** an invitation was sent: the tab's count is read again */
  onChanged: () => void;
  /** the state shown first */
  first?: "pending" | "expired";
}) {
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filters>({ state: first });
  const state = filters.state as "pending" | "accepted" | "expired" | "canceled" | undefined;
  const invites = usePagedList(
    (a) => unwrap(client.GET("/admin/orgs/{id}/invitations", { params: { path: { id: orgId }, query: { ...a, state } } })),
    [orgId, state],
    q,
  );
  const can = useCan();
  const invite = useInviteActions(() => (invites.reload(), onChanged()));
  /** still open, and not for a role beyond what this person may give (the API refuses it anyway) */
  const mayTouch = (i: (typeof invites.items)[number]) =>
    !i.acceptedAt && !i.revokedAt && can("members:invite") && (i.orgRole === "MEMBER" || can("members.roles:manage"));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Quem recebe o convite abre o link, cria a própria senha e entra na organização. O link vale 1 hora e só pode ser usado uma vez; se
          vencer, envie de novo pelo menu do convite.
        </p>
        <Invite
          orgId={orgId}
          appIds={appIds}
          appName={appName}
          roles={roles}
          groups={groups}
          onDone={() => (invites.reload(), onChanged())}
        />
      </div>
      <ErrorBanner error={invites.error} onRetry={invites.reload} />
      <ActionError error={invite.act.error} />
      <TableToolbar>
        <div className="flex items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar por e-mail..." label="Buscar convites" />
          <FilterMenu fields={INVITE_FILTERS} value={filters} onChange={setFilters} />
        </div>
        <ListCount shown={invites.items.length} total={invites.total} noun="convites" />
      </TableToolbar>
      {invites.loading ? (
        <Loading what="convites" />
      ) : invites.items.length === 0 ? (
        <Empty icon={<MailIcon />}>
          {q.trim() ? <>Nenhum convite para “{q}”.</> : activeCount(filters) ? "Nenhum convite com esses filtros." : "Nenhum convite."}
        </Empty>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                <TableHead>Papel</TableHead>
                <TableHead>Grupos e papéis</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Validade</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {invites.items.map((i) => {
                const st = inviteState(i);
                return (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{i.email}</TableCell>
                    <TableCell>{ORG_ROLE_LABEL[i.orgRole] ?? i.orgRole}</TableCell>
                    <TableCell className="text-muted-foreground">{inviteGives(i, groups)}</TableCell>
                    <TableCell>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{st.when}</TableCell>
                    <TableCell>
                      {mayTouch(i) && (
                        <RowActions label={`Ações do convite de ${i.email}`} disabled={invite.act.busy} actions={invite.actions(i)} />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <LoadMore
            shown={invites.items.length}
            total={invites.total}
            noun="convites"
            hasMore={invites.hasMore}
            busy={invites.loadingMore}
            onMore={invites.loadMore}
          />
        </>
      )}
    </div>
  );
}

/** See the person, suspend or reactivate, remove: one "⋯" in the member's header; the destructive ones ask first. */
function MemberActions({
  orgId,
  m,
  act,
  reload,
  canManage,
  seesUsers,
}: {
  orgId: string;
  m: Member;
  act: ReturnType<typeof useAct>;
  reload: () => void;
  canManage: boolean;
  seesUsers: boolean;
}) {
  const mp = { params: { path: { id: orgId, memberId: m.id } } };
  const active = m.status === "ACTIVE";
  const who = m.name || m.email;
  const [asking, setAsking] = useState<"suspend" | "remove" | null>(null);
  const unsuspend = () => act.run(() => unwrap(client.POST("/admin/orgs/{id}/members/{memberId}/unsuspend", mp)), reload);
  const actions: RowAction[] = [
    ...(seesUsers ? [{ label: "Ver usuário", icon: <UserIcon />, onSelect: () => navigate(href("users", m.userId)) }] : []),
    ...(canManage
      ? [
          active
            ? { label: "Suspender", icon: <PauseCircleIcon />, onSelect: () => setAsking("suspend"), danger: true }
            : { label: "Reativar", icon: <PlayCircleIcon />, onSelect: unsuspend },
          { label: "Remover da organização", icon: <UserMinusIcon />, onSelect: () => setAsking("remove"), danger: true },
        ]
      : []),
  ];
  return (
    <>
      {actions.length > 0 && <RowActions label={`Ações de ${who}`} actions={actions} disabled={act.busy} className="size-8" />}
      <ConfirmDialog
        open={asking === "suspend"}
        onOpenChange={(o) => setAsking(o ? "suspend" : null)}
        icon={<PauseCircleIcon />}
        title={`Suspender ${who}?`}
        description="A pessoa deixa de entrar nos aplicativos desta organização até ser reativada. As outras organizações dela não mudam."
        actionLabel="Suspender"
        onConfirm={() => act.run(() => unwrap(client.POST("/admin/orgs/{id}/members/{memberId}/suspend", mp)), reload)}
      />
      <ConfirmDialog
        open={asking === "remove"}
        onOpenChange={(o) => setAsking(o ? "remove" : null)}
        icon={<UserMinusIcon />}
        title={`Remover ${who} da organização?`}
        description="A pessoa perde o acesso a todos os aplicativos desta organização. A conta continua existindo; para voltar, precisa de um novo convite."
        actionLabel="Remover"
        onConfirm={() => act.run(() => unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}", mp)), reload)}
      />
    </>
  );
}

/** One member, on the right of the list: who, their role in the org, the actions and their access to each app. */
function MemberDetail({
  orgId,
  m,
  act,
  reload,
  onAccess,
  appIds,
  appName,
  roles,
  seesUsers,
}: {
  orgId: string;
  m: Member;
  act: ReturnType<typeof useAct>;
  reload: () => void;
  /** their groups or their own access changed */
  onAccess: () => void;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  /** may open the person's own page */
  seesUsers: boolean;
}) {
  const can = useCan();
  const mp = { params: { path: { id: orgId, memberId: m.id } } };
  // the panel itself is the access editor: the menu keeps the rest (see the user, suspend, remove)
  const canAccess = can("access:assign") && (can("access:assign_all") || m.orgRole !== "OWNER");
  const canManage = can("members:manage") && (can("members.roles:manage") || m.orgRole === "MEMBER");
  const active = m.status === "ACTIVE";
  const who = m.name || m.email;
  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar url={userAvatar(m.userId, m.avatarUpdatedAt)} name={who} seed={m.userId} size={40} round />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-semibold">{who}</span>
              <Badge tone={active ? "success" : "warning"}>{MEMBER_STATUS_LABEL[m.status] ?? m.status}</Badge>
            </div>
            <div className="truncate text-sm text-muted-foreground">{m.email}</div>
          </div>
        </div>
        <MemberActions orgId={orgId} m={m} act={act} reload={reload} canManage={canManage} seesUsers={seesUsers} />
      </div>
      {/* the role sits right after its label, not across the panel */}
      <div className="flex items-center gap-3 px-5 py-3 text-sm">
        <span className="text-muted-foreground">Papel na organização</span>
        {can("members.roles:manage") ? (
          <Select
            value={m.orgRole}
            disabled={act.busy}
            onValueChange={(v) =>
              act.run(() => unwrap(client.PATCH("/admin/orgs/{id}/members/{memberId}", { ...mp, body: { orgRole: v as OrgRole } })), reload)
            }
          >
            <SelectTrigger aria-label={`Papel de ${m.email}`} className="h-8 w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORG_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ORG_ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="inline-flex items-center gap-2 font-medium">
            {ORG_ROLE_LABEL[m.orgRole as OrgRole] ?? m.orgRole}
            <LockedTip reason="Você não tem a permissão de mudar papéis (members.roles:manage)." />
          </span>
        )}
      </div>
      {!canAccess && (
        <div className="grid gap-1 px-5 pb-5">
          <SmallTitle>Acesso aos aplicativos</SmallTitle>
          <p className="text-sm text-muted-foreground">Você não tem a permissão de mudar o acesso desta pessoa (access:assign).</p>
        </div>
      )}
      {canAccess && (
        <div className="px-5 pb-5">
          <MemberAccess orgId={orgId} member={m} appIds={appIds} appName={appName} roles={roles} onChange={onAccess} />
        </div>
      )}
    </section>
  );
}

function Members({
  orgId,
  onChanged,
  rolesError,
  act,
  appIds,
  appName,
  roles,
  groups,
  onGroups,
  seesUsers,
  addsExisting,
  attention,
}: {
  orgId: string;
  groups: OrgGroup[];
  /** someone entered or left a group: the counts are read again */
  onGroups: () => void;
  /** may open a person's own page (users:read in Aegis) */
  seesUsers: boolean;
  /** may add an account without an invitation (members:invite in Aegis, and the list of users) */
  addsExisting: boolean;
  /** the filter on when the page opens */
  attention?: Attention;
  /** a member joined or left: the tab's count is read again */
  onChanged: () => void;
  rolesError: unknown;
  act: ReturnType<typeof useAct>;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const can = useCan();
  const [openMember, setOpenMember] = useState<string>();
  const [filter, setFilter] = useState<MemberFilter>({ attention });
  const [q, setQ] = useState("");
  // paged by the API, searched there too; "Só com exceções" is a server filter
  const members = usePagedList(
    (a) =>
      unwrap(
        client.GET("/admin/orgs/{id}/members", {
          params: { path: { id: orgId }, query: { ...a, ...filter, custom: filter.custom ? "true" : undefined } },
        }),
      ),
    [orgId, filter],
    q,
  );
  const reload = () => (members.reload(), onChanged());
  const shown = members.data;
  // how many have exceptions, in the whole org (not just the loaded pages)
  const customTotal = useLoad(
    () =>
      unwrap(client.GET("/admin/orgs/{id}/members", { params: { path: { id: orgId }, query: { limit: 1, custom: "true" } } })).then(
        (p) => p.total,
      ),
    [orgId, members.total],
  );
  // the person on the right: the one clicked, else the first of the page
  const current = shown?.find((m) => m.id === openMember) ?? shown?.[0];
  const customCount = customTotal.data ?? 0;
  const id = orgId;
  return (
    <div>
      <ErrorBanner error={members.error} onRetry={members.reload} />
      <ErrorBanner error={rolesError} />
      <ListState
        loading={members.loading}
        empty={members.data?.length === 0 && !q.trim() && !activeFilters(filter) && "Nenhum membro."}
        what="membros"
      >
        <div>
          {/*
            one frame as tall as the screen: the list scrolls inside its column, so the search stays on top and the ways
            in (invite, add existing) stay at the bottom however many members there are; the person scrolls on its own
          */}
          <div className="grid overflow-hidden rounded-[12px] border lg:h-[calc(100dvh-15rem)] lg:min-h-[30rem] lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0">
              <div className="flex shrink-0 items-center gap-2 p-3 pb-2">
                <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar" label="Buscar membros" className="min-w-0 flex-1" />
                <MemberFilters
                  value={filter}
                  onChange={setFilter}
                  apps={appIds.map((a) => ({ id: a, name: appName(a) }))}
                  groups={groups}
                  customCount={customCount}
                  canManage={can("members:manage")}
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 max-lg:max-h-96">
                <ul className="grid gap-0.5">
                  {(shown ?? []).map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => setOpenMember(m.id)}
                        aria-current={current?.id === m.id}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors duration-100 hover:bg-surface-2",
                          current?.id === m.id && "bg-surface-2 font-medium",
                        )}
                      >
                        <Avatar url={userAvatar(m.userId, m.avatarUpdatedAt)} name={m.name || m.email} seed={m.userId} size={28} round />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{m.name || m.email}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[
                              ORG_ROLE_LABEL[m.orgRole as OrgRole],
                              ...groups.filter((g) => m.groupIds?.includes(g.id)).map((g) => g.name),
                            ].join(" · ")}
                          </span>
                        </span>
                        {m.status !== "ACTIVE" && <Badge tone="warning">{MEMBER_STATUS_LABEL[m.status] ?? m.status}</Badge>}
                        {m.customAccess && (
                          <Badge tone="warning" dot={false}>
                            exceções
                          </Badge>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                <LoadMore
                  shown={members.items.length}
                  total={members.total}
                  noun="membros"
                  hasMore={members.hasMore}
                  busy={members.loadingMore}
                  onMore={members.loadMore}
                />
              </div>
              {(can("members:invite") || addsExisting) && (
                <div className="grid shrink-0 gap-2 border-t p-3">
                  {can("members:invite") && (
                    <Invite orgId={orgId} appIds={appIds} appName={appName} roles={roles} groups={groups} onDone={() => {}} wide />
                  )}
                  {addsExisting && (
                    <AddExisting orgId={orgId} memberUserIds={new Set((members.data ?? []).map((m) => m.userId))} onDone={reload} wide />
                  )}
                </div>
              )}
            </div>
            {!shown?.length && (
              <p className="p-6 text-sm text-muted-foreground">
                {q.trim() ? <>Nenhum resultado para “{q}”.</> : "Ninguém com esses filtros."}
              </p>
            )}
            {current && (
              <div className="min-h-0 min-w-0 overflow-y-auto">
                <MemberDetail
                  key={current.id}
                  orgId={id}
                  m={current}
                  act={act}
                  reload={reload}
                  appIds={appIds}
                  appName={appName}
                  roles={roles}
                  seesUsers={seesUsers}
                  onAccess={() => (members.reload(), onGroups())}
                />
              </div>
            )}
          </div>
        </div>
      </ListState>
    </div>
  );
}

type CardApp = { id: string; name: string; slug: string; iconUrl: string | null };
type Entitled = Res<"/admin/orgs/{id}/apps", "get">[number];
/** An app that can manage organizations: whether it manages this one, and whether it closed it for itself. */
function ManagedByApp({ a, orgId, act, reload }: { a: Entitled; orgId: string; act: ReturnType<typeof useAct>; reload: () => void }) {
  const can = useCan();
  const toggle = async (managed: boolean) => {
    const question = managed
      ? `Deixar ${a.name} gerenciar esta organização? Ele poderá adicionar e remover pessoas e mudar os papéis delas nele, sem alguém da equipe aprovar.`
      : `Impedir ${a.name} de gerenciar esta organização? Os convites pendentes que ele enviou deixam de funcionar. Quem já tem acesso continua entrando.`;
    if (!(await askConfirm(question, { actionLabel: managed ? "Permitir" : "Impedir", danger: !managed }))) return;
    act.run(
      () =>
        unwrap(client.PUT("/admin/orgs/{id}/apps/{appId}/management", { params: { path: { id: orgId, appId: a.id } }, body: { managed } })),
      reload,
    );
  };
  return (
    <div className="grid gap-1.5 border-t pt-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Gerencia os membros daqui</span>
        {can("orgs.entitlements:manage") ? (
          <Switch checked={a.managed} disabled={act.busy} aria-label={`${a.name} gerencia esta organização`} onCheckedChange={toggle} />
        ) : (
          <span>{a.managed ? "Sim" : "Não"}</span>
        )}
      </div>
      {a.suspendedByApp && <Badge tone="warning">Fechada pelo próprio aplicativo</Badge>}
    </div>
  );
}
/** One app of the catalog for this org: its switch says whether the org may use it. */
function EntitledAppCard({
  a,
  on,
  orgId: id,
  act,
  reload,
  link,
}: {
  a: CardApp;
  /** what this org has with the app, when it may use it */
  link?: Entitled;
  on: boolean;
  orgId: string;
  act: ReturnType<typeof useAct>;
  reload: () => void;
}) {
  const can = useCan();
  const entitled = { reload };
  return (
    <div
      className={cn("grid content-start gap-3 rounded-xl border p-3 transition-colors duration-100", on ? "bg-surface" : "bg-transparent")}
    >
      <div className="flex items-center gap-3">
        <AppIcon id={a.id} url={a.iconUrl} name={a.name} size={36} />
        <div className="min-w-0 flex-1">
          {/* long names are cut with "…": the full one on hover */}
          <Tip text={a.name}>
            <div className="truncate text-sm font-medium">{a.name}</div>
          </Tip>
          {a.slug && <div className="truncate font-mono text-xs text-muted-foreground">{a.slug}</div>}
        </div>
        {can("orgs.entitlements:manage") ? (
          <Switch
            checked={on}
            disabled={act.busy}
            aria-label={`${on ? "Tirar" : "Liberar"} ${a.name}`}
            onCheckedChange={async (v) => {
              // turning an app off takes it from every member of the org: it asks first
              if (
                !v &&
                !(await askConfirm(`Tirar ${a.name} desta organização? Os membros perdem o acesso a ele e os papéis que tinham nele.`, {
                  actionLabel: "Tirar acesso",
                }))
              )
                return;
              act.run(
                () =>
                  unwrap(
                    v
                      ? client.PUT("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a.id } } })
                      : client.DELETE("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a.id } } }),
                  ),
                entitled.reload,
              );
            }}
          />
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Switch checked={on} disabled aria-label={a.name} />
            <LockedTip reason="Você não tem a permissão de liberar aplicativos (orgs.entitlements:manage)." />
          </span>
        )}
      </div>
      {link && (link.provisioning || link.managed) && <ManagedByApp a={link} orgId={id} act={act} reload={reload} />}
    </div>
  );
}

/** Which apps the org may use: who may release them toggles them; others see the list. */
function EntitledApps({
  id,
  entitled,
  apps,
  appIds,
  appName,
  act,
}: {
  id: string;
  entitled: { data?: Entitled[]; error: unknown; loading: boolean; reload: () => void };
  apps: { data?: CardApp[]; error: unknown; loading: boolean };
  appIds: string[];
  appName: (id: string) => string;
  act: ReturnType<typeof useAct>;
}) {
  const _can = useCan();
  return (
    <div>
      <ErrorBanner error={entitled.error} onRetry={entitled.reload} />
      {apps.error ? (
        <p className="mb-2 text-muted-foreground">Os nomes dos aplicativos não estão disponíveis para sua conta; mostrando os IDs.</p>
      ) : null}
      {entitled.loading || (apps.loading && !apps.data) ? (
        <Loading what="aplicativos liberados" />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          {/* every app of the catalog, as a card; the switch says whether this org may use it */}
          {(apps.data ?? appIds.map((a) => ({ id: a, name: appName(a), slug: "", iconUrl: null }))).map((a) => (
            <EntitledAppCard
              key={a.id}
              a={a}
              link={entitled.data?.find((x) => x.id === a.id)}
              on={appIds.includes(a.id)}
              orgId={id}
              act={act}
              reload={entitled.reload}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type Landing = { tab: string; attention?: Attention; invites?: "expired" };
const BY_HASH = new Map<string, Landing>([
  ["visao", { tab: "overview" }],
  ["membros", { tab: "members" }],
  ["membros-sem-fator", { tab: "members", attention: "no_factor" }],
  ["membros-sem-aplicativo", { tab: "members", attention: "no_app" }],
  ["grupos", { tab: "groups" }],
  ["convites", { tab: "invites" }],
  ["convites-vencidos", { tab: "invites", invites: "expired" }],
  ["aplicativos", { tab: "apps" }],
]);

/** How many of each the tabs and the overview show, and the access groups (a short list, read whole). */
function useOrgNumbers(id: string, can: Can) {
  const p = { params: { path: { id } } };
  const pendingCount = useLoad(
    () =>
      can("members:invite")
        ? unwrap(client.GET("/admin/orgs/{id}/invitations", { ...p, params: { ...p.params, query: { limit: 1, state: "pending" } } })).then(
            (r) => r.total,
          )
        : Promise.resolve(undefined),
    [id, can("members:invite")],
  );
  const adminCount = useLoad(
    () =>
      unwrap(client.GET("/admin/orgs/{id}/members", { ...p, params: { ...p.params, query: { limit: 1, orgRole: "ADMIN" } } })).then(
        (r) => r.total,
      ),
    [id],
  );
  // the members themselves are paged inside their tab: here only how many there are
  const memberCount = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members", { ...p, params: { ...p.params, query: { limit: 1 } } })).then((r) => r.total),
    [id],
  );
  const groups = useLoad(
    () => (can("members:read") ? unwrap(client.GET("/admin/orgs/{id}/groups", p)) : Promise.resolve(undefined)),
    [id, can("members:read")],
  );
  return { pendingCount, adminCount, memberCount, groups };
}

/** The tabs this person may open, each with how many there are. */
function OrgTabs({ members, groups, invites, apps }: { members?: number; groups?: number; invites?: number; apps?: number }) {
  const can = useCan();
  return (
    <>
      <TabsTrigger value="overview" className={bandTab}>
        Visão geral
      </TabsTrigger>
      <TabsTrigger value="members" className={bandTab}>
        Membros <TabCount n={members} />
      </TabsTrigger>
      {can("members:read") && (
        <TabsTrigger value="groups" className={bandTab}>
          Grupos de acesso <TabCount n={groups} />
        </TabsTrigger>
      )}
      {can("members:invite") && (
        <TabsTrigger value="invites" className={bandTab}>
          Convites <TabCount n={invites} />
        </TabsTrigger>
      )}
      {can("catalog:read") && (
        <TabsTrigger value="apps" className={bandTab}>
          Aplicativos <TabCount n={apps} />
        </TabsTrigger>
      )}
    </>
  );
}

export default function OrgDetail({ id }: { id: string }) {
  const p = { params: { path: { id } } };
  const { can } = usePermissions(id);
  // the app catalog (names, roles) is read only by who assigns access or invites with roles
  const assigns = can("access:assign") || can("members:invite");
  const org = useLoad(() => unwrap(client.GET("/admin/orgs/{id}", p)), [id]);
  const { pendingCount, adminCount, memberCount, groups } = useOrgNumbers(id, can);
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", p)), [id]);
  const apps = useLoad(
    () =>
      can("catalog:read")
        ? unwrap(client.GET("/admin/apps", { params: { query: { limit: 200 } } })).then((p) => p.items)
        : Promise.resolve(undefined),
    [can("catalog:read")],
  );
  const { can: inAegis } = usePermissions(null);
  const act = useAct();

  // the org's apps come with their names (any member reads them); the catalog adds the others
  const appIds = (entitled.data ?? []).map((a) => a.id);
  const names = new Map([...(apps.data ?? []), ...(entitled.data ?? [])].map((a) => [a.id, a.name]));
  const appName = (a: string) => names.get(a) ?? a;
  const roles = useLoad(async (): Promise<RolesByApp> => {
    if (!assigns) return {};
    const all = await Promise.all(appIds.map((a) => unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: a } } }))));
    return Object.fromEntries(appIds.map((a, i) => [a, all[i] ?? []]));
  }, [appIds.join(","), assigns]);

  const choices: AppChoice[] = (entitled.data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    iconUrl: a.iconUrl,
    roles: roles.data?.[a.id] ?? [],
  }));

  const o = org.data;
  // the URL hash may name a tab and its first filter (a link from elsewhere): only known names count
  const [landing] = useState<Landing>(() => BY_HASH.get(location.hash.slice(1)) ?? { tab: "overview" });
  const [tab, setTab] = useState(landing.tab);

  if (isForbidden(org.error)) return <NoAccess what="esta organização" />;
  return (
    <CanContext.Provider value={can}>
      <ErrorBanner error={org.error} onRetry={org.reload} />
      <ActionError error={act.error} />
      {org.loading && <Loading what="organização" shape="page" />}
      {o && (
        <Tabs value={tab} onValueChange={setTab}>
          <PageBand header={<OrgHeader org={o} act={act} reload={org.reload} />}>
            <OrgTabs members={memberCount.data} groups={groups.data?.length} invites={pendingCount.data} apps={entitled.data?.length} />
          </PageBand>
          <TabsContent value="overview">
            <OrgSettings
              org={o}
              act={act}
              reload={org.reload}
              counts={{ members: memberCount.data, apps: entitled.data?.length, admins: adminCount.data, invites: pendingCount.data }}
              onOpen={setTab}
            />
          </TabsContent>
          <TabsContent value="members">
            <Members
              orgId={id}
              onChanged={memberCount.reload}
              rolesError={roles.error}
              act={act}
              appIds={appIds}
              appName={appName}
              roles={roles.data ?? {}}
              groups={groups.data ?? []}
              onGroups={groups.reload}
              seesUsers={inAegis("users:read")}
              addsExisting={inAegis("members:invite") && inAegis("users:read")}
              attention={landing.attention}
            />
          </TabsContent>
          <TabsContent value="groups">
            <OrgGroups orgId={id} groups={groups.data} error={groups.error} apps={choices} reload={groups.reload} />
          </TabsContent>
          {can("members:invite") && (
            <TabsContent value="invites">
              <Invitations
                orgId={id}
                appIds={appIds}
                appName={appName}
                roles={roles.data ?? {}}
                groups={groups.data ?? []}
                onChanged={pendingCount.reload}
                first={landing.invites}
              />
            </TabsContent>
          )}
          {can("catalog:read") && (
            <TabsContent value="apps">
              <EntitledApps id={id} entitled={entitled} apps={apps} appIds={appIds} appName={appName} act={act} />
            </TabsContent>
          )}
        </Tabs>
      )}
    </CanContext.Provider>
  );
}
