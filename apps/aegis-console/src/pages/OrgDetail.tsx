import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  LockIcon,
  MailIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  Settings2Icon,
  ShieldIcon,
  Trash2Icon,
} from "lucide-react";
import type * as React from "react";
import { useEffect, useId, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { type AppKind, EveryoneRow, ReleaseDialog } from "@/components/app-kind";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { KvRow } from "@/components/cards";
import { askConfirm } from "@/components/confirm-host";
import { DangerRow, DangerZone } from "@/components/danger-zone";
import { activeCount, type FilterField, FilterMenu, known } from "@/components/filter-menu";
import { MODAL_TABS, WIDE_MODAL } from "@/components/group-parts";
import { type Delivery, DeliveryField, INVITE_LINK, useInviteActions } from "@/components/link-actions";
import { announceLink } from "@/components/link-host";
import { usePage } from "@/components/list-pager";
import { ListCount, LoadMore } from "@/components/load-more";
import { type Attention, activeFilters, type MemberFilter, MemberFilters } from "@/components/member-filters";
import { OrgDeleteDialog } from "@/components/org-delete";
import { type AppChoice, GroupPills, InviteGroups, type OrgGroup, OrgGroups } from "@/components/org-groups";
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { PendingBar } from "@/components/pending-bar";
import { AddToggle, PersonList } from "@/components/person-list";
import { type RowAction, RowActions } from "@/components/row-actions";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { accessGiven, integratedLeft, JOIN_HINT, removeAccessQuestion, takeAppQuestion } from "@/lib/access-text";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { useMail } from "@/lib/mail";
import { resourceTree, setMany } from "@/lib/matrix";
import { usePagedList } from "@/lib/paged";
import { type Can, CanContext, useCan, usePermissions } from "@/lib/perms";
import { matches, useDebounced } from "@/lib/search";
import { useUrlFilters, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { navigate, useLeaveGuard } from "../router";
import {
  ActionError,
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  isForbidden,
  ListState,
  LoadFailed,
  Loading,
  LockedTip,
  NoAccess,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
export type Member = Res<"/admin/orgs/{id}/members", "get">["items"][number];
type OrgRole = Member["orgRole"];
const ORG_ROLES: OrgRole[] = ["OWNER", "ADMIN", "MEMBER"];
const ORG_ROLE_LABEL: Record<OrgRole, string> = { OWNER: "Dono", ADMIN: "Administrador", MEMBER: "Membro" };
/** what each role may do, in one line */
const ROLE_HINT: Record<OrgRole, string> = {
  OWNER: "Pode tudo na organização, inclusive dar qualquer papel.",
  ADMIN: "Cuida dos membros, dos convites e dos grupos.",
  MEMBER: "Só entra nos aplicativos que ganhou.",
};
const ORG_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };
const MEMBER_STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
/** null: an integrated app, which decides on its own what each person may do */
export type RolesByApp = Record<string, Role[] | null>;
export async function loadRoles(apps: { id: string; kind: AppKind }[]): Promise<RolesByApp> {
  const rolesOf = ({ id, kind }: (typeof apps)[number]) =>
    kind === "INTEGRATED" ? null : unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id } } }));
  return Object.fromEntries(await Promise.all(apps.map(async (a) => [a.id, await rolesOf(a)] as const)));
}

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
  locked,
}: {
  roles: Role[];
  sel: Set<string>;
  current: string[];
  busy: boolean;
  appName: string;
  onToggle: (roleId: string, on: boolean) => void;
  /** roles a group already gives: on and locked, with the group's name */
  locked?: Map<string, string>;
}) {
  if (roles.length === 0) return <p className="text-sm text-muted-foreground">Este aplicativo não tem papéis.</p>;
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0" aria-label={`Papéis em ${appName}`}>
      {roles.map((r) => {
        const group = locked?.get(r.id);
        const on = !!group || sel.has(r.id);
        const pill = (
          <button
            key={r.id}
            type="button"
            aria-pressed={on}
            disabled={busy || !!group}
            onClick={() => onToggle(r.id, !on)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors disabled:opacity-50",
              on
                ? "border-link/60 bg-link/12 text-link"
                : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground",
              !group && on !== current.includes(r.id) && "outline-2 outline-offset-1 outline-warn/70 outline-dashed",
              group && "disabled:opacity-70",
            )}
          >
            {on && <CheckIcon className="size-3.5" />}
            {r.name}
          </button>
        );
        // a disabled button gets no pointer events: the span carries the tooltip
        return group ? (
          <Tip key={r.id} text={`Vem do grupo ${group}`}>
            <span className="inline-flex">{pill}</span>
          </Tip>
        ) : (
          pill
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
/** what an app's card shows: the line under its name, the switch, the roles, and the roles locked by a group */
function cardView(c: {
  access: boolean;
  hasAccess: boolean;
  viaGroups: { name: string; roleIds: string[] }[];
  roles: number;
  grants: number;
  integrated: boolean;
  everyone: boolean;
}) {
  const own = [`${c.roles} ${c.roles === 1 ? "papel" : "papéis"}`, c.grants > 0 && `${c.grants} ${c.grants === 1 ? "exceção" : "exceções"}`]
    .filter(Boolean)
    .join(" · ");
  const group = c.viaGroups.length > 0 && `pelo grupo ${c.viaGroups.map((g) => g.name).join(", ")}`;
  return {
    hint:
      [c.everyone && "todos os membros entram", c.access && !c.everyone && (c.integrated ? "acesso individual" : own), group]
        .filter(Boolean)
        .join(" · ") || "sem acesso",
    // by a group only, the person already enters: no switch, a role more gives them their own access
    // and while every member enters, one person cannot be taken out
    showSwitch: !c.everyone && (c.access || c.hasAccess || !c.viaGroups.length),
    showBody: !c.integrated && (c.access || c.viaGroups.length > 0),
    locked: new Map(c.viaGroups.flatMap((g) => g.roleIds.map((id) => [id, g.name] as const))),
  };
}

function AppRoles({
  orgId,
  member,
  appId,
  appName,
  roles: catalog,
  current,
  currentGrants,
  hasAccess,
  everyone,
  viaGroups,
  onSaved,
}: {
  orgId: string;
  member: Member;
  appId: string;
  appName: string;
  /** null: an integrated app */
  roles: Role[] | null;
  current: string[];
  currentGrants: string[];
  /** every member of the org enters it */
  everyone: boolean;
  /** given to this person, outside the groups (the org being entitled is not enough to sign in) */
  hasAccess: boolean;
  /** the groups that already open it for this person */
  viaGroups: { name: string; roleIds: string[] }[];
  onSaved: () => void;
}) {
  const integrated = catalog === null;
  const roles = catalog ?? [];
  const perms = useLoad(
    () => (integrated ? Promise.resolve([]) : unwrap(client.GET("/admin/apps/{id}/permissions", { params: { path: { id: appId } } }))),
    [appId, integrated],
  );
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
  const who = member.name || member.email;
  const save = async () => {
    const question = removeAccessQuestion({ who, app: appName, integrated, groups: viaGroups.map((g) => g.name) });
    if (!access && !(await askConfirm(question, { actionLabel: "Tirar acesso", danger: true }))) return;
    act.run(
      () => saveAccess(path, { access, hasAccess, accessDiff, roleDiff, grantDiff, roleIds: [...sel], permissionIds: [...grants] }),
      () => (notify("success", access ? `Acesso a ${appName} aplicado.` : `Acesso individual de ${who} a ${appName} removido.`), onSaved()),
    );
  };
  // what the selected roles already give, and through which role (shown greyed, not editable)
  const via = viaRoles(roles, new Set([...sel, ...viaGroups.flatMap((g) => g.roleIds)]));
  const { hint, showSwitch, showBody, locked } = cardView({
    access,
    hasAccess,
    viaGroups,
    roles: sel.size,
    grants: currentGrants.length,
    integrated,
    everyone,
  });
  return (
    <div className={cn("rounded-lg border p-3 transition-colors duration-100", access ? "border-link/40 bg-link/5" : "bg-transparent")}>
      <div className="flex items-center gap-3">
        <AppIcon id={appId} url={null} name={appName} size={28} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold">{appName}</span>
            {access && !everyone && (
              <Badge tone="info" dot={false} className="shrink-0">
                Só desta pessoa
              </Badge>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">{hint}</div>
        </div>
        {/* by a group only, the person already enters: no switch, a role more gives them their own access */}
        {showSwitch && (
          <Tip text={access ? "Tira o acesso que é só desta pessoa" : "Dá acesso só a esta pessoa, fora dos grupos"}>
            {/* the tooltip writes its own data-state, which the switch uses for "on": the span takes it */}
            <span className="inline-flex">
              <Switch checked={access} onCheckedChange={setAccess} disabled={act.busy} aria-label={`Acesso só desta pessoa a ${appName}`} />
            </span>
          </Tip>
        )}
      </div>
      {showBody && (
        <div className="mt-3">
          <ActionError error={act.error} />
          <RolePills
            roles={roles}
            sel={access ? sel : new Set()}
            current={current}
            busy={act.busy}
            appName={appName}
            locked={locked}
            onToggle={(id, on) => (setAccess(true), setSel((x) => setMany(x, [id], on)))}
          />
          {access && (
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
          )}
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

/** true when the member enters the app, on their own, by a group or as any member */
const entersApp = (mine?: { direct: boolean; everyone: boolean; groups: unknown[] }) =>
  !!mine && (mine.direct || mine.everyone || mine.groups.length > 0);

/** the org's apps a member does not enter yet, each with "Adicionar" */
function AppsToAdd({
  shown,
  pager,
  appName,
  busy,
  onAdd,
  none,
}: {
  shown: string[];
  pager: React.ReactNode;
  appName: (id: string) => string;
  busy: boolean;
  onAdd: (id: string) => void;
  none: string;
}) {
  return (
    <div className={cn(cardClass, "overflow-hidden")}>
      <ul className="grid gap-0.5 p-1.5">
        {shown.map((a) => (
          <li key={a} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm hover:bg-surface-2">
            <AppIcon id={a} url={null} name={appName(a)} size={28} />
            <span className="min-w-0 flex-1 truncate font-medium">{appName(a)}</span>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onAdd(a)}>
              Adicionar
            </Button>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-2.5 text-sm text-muted-foreground">{none}</li>}
      </ul>
      {pager && <ul className="border-t">{pager}</ul>}
    </div>
  );
}

/**
 * A member's apps, like a group's members: the ones they enter (on their own or by a group), searched and paged, each
 * with its roles; "Adicionar" turns the list into the org's apps they do not enter yet.
 */
function MemberApps({
  orgId,
  member,
  appIds,
  appName,
  roles,
  onChange,
}: {
  orgId: string;
  member: Member;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  onChange: () => void;
}) {
  const cur = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members/{memberId}/apps", { params: { path: { id: orgId, memberId: member.id } } })),
    [orgId, member.id],
  );
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const act = useAct();
  const has = (a: string) => entersApp(cur.data?.find((x) => x.applicationId === a));
  const pool = appIds.filter((a) => has(a) !== adding && appName(a).toLowerCase().includes(q.trim().toLowerCase()));
  const page = usePage(pool, 4);
  const saved = () => (cur.reload(), onChange());
  const look = adding ? "Buscar aplicativo para dar" : "Buscar aplicativo";
  const nothing = q
    ? "Nenhum aplicativo com esse nome"
    : adding
      ? "Já entra em todos os aplicativos da organização"
      : "Não entra em nenhum aplicativo";
  if (cur.loading && !cur.data) return <Loading what="acesso" shape="lines" />;
  if (cur.error || !cur.data) return <ErrorBanner error={cur.error} onRetry={cur.reload} />;
  if (appIds.length === 0)
    return (
      <Empty bare icon={<LayoutGridIcon />}>
        A organização não tem nenhum aplicativo liberado
      </Empty>
    );
  const add = (a: string) =>
    act.run(
      () =>
        unwrap(
          client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}", {
            params: { path: { id: orgId, memberId: member.id, appId: a } },
            body: { roleIds: [] },
          }),
        ),
      () => (
        notify(
          "success",
          accessGiven({
            who: member.name || member.email,
            app: appName(a),
            integrated: roles[a] === null,
            suspended: member.status !== "ACTIVE",
          }),
        ),
        saved()
      ),
    );
  return (
    <div className="grid gap-3">
      <ActionError error={act.error} />
      <div className="flex gap-2">
        <SearchInput value={q} onChange={(v) => (setQ(v), page.reset())} label={look} placeholder={`${look}...`} className="flex-1" />
        <AddToggle adding={adding} onToggle={() => (setAdding(!adding), setQ(""), page.reset())} back="Ver aplicativos" />
      </div>
      {adding ? (
        <AppsToAdd shown={page.shown} pager={page.pager} appName={appName} busy={act.busy} onAdd={add} none={`${nothing}.`} />
      ) : (
        <div className="grid gap-2">
          {page.shown.map((a) => {
            const mine = cur.data?.find((x) => x.applicationId === a);
            return (
              <AppRoles
                key={a}
                orgId={orgId}
                member={member}
                appId={a}
                appName={appName(a)}
                roles={roles[a] === undefined ? [] : roles[a]}
                current={mine?.roleIds ?? []}
                currentGrants={mine?.permissionIds ?? []}
                hasAccess={!!mine?.direct}
                everyone={!!mine?.everyone}
                viaGroups={mine?.groups ?? []}
                onSaved={saved}
              />
            );
          })}
          {!pool.length && (
            <Empty bare icon={<LayoutGridIcon />}>
              {nothing}
            </Empty>
          )}
          {page.pager && <ul className={cn(cardClass, "overflow-hidden")}>{page.pager}</ul>}
        </div>
      )}
    </div>
  );
}

function AddExisting({ orgId, memberUserIds, onDone }: { orgId: string; memberUserIds: Set<string>; onDone: () => void }) {
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const search = useDebounced(q.trim());
  // the server searches every user (not only the newest page); members of this org are left out here
  const users = useLoad(
    () => unwrap(client.GET("/admin/users", { params: { query: { limit: 50, q: search || undefined } } })).then((p) => p.items),
    [search],
  );
  const candidates = (users.data ?? [])
    .filter((u) => !memberUserIds.has(u.id))
    .map((u) => ({ userId: u.id, name: u.name, email: u.email, avatarUpdatedAt: u.avatarUpdatedAt }));
  const picked = users.data?.find((u) => u.id === userId);
  return (
    <FormDialog
      trigger="Adicionar existente"
      title="Adicionar usuário existente"
      description="Vincula agora uma conta que já existe, sem convite."
      submitLabel="Adicionar"
      submit={async () => {
        if (!userId) throw new Error("Escolha o usuário.");
        await unwrap(client.POST("/admin/orgs/{id}/members", { params: { path: { id: orgId } }, body: { userId, orgRole } }));
        notify("success", `${picked?.email ?? "Usuário"} adicionado.`);
      }}
      onDone={() => (setQ(""), setUserId(""), setOrgRole("MEMBER"), onDone())}
    >
      <PersonList
        people={candidates}
        loading={users.loading}
        q={q}
        onQ={setQ}
        searchLabel="Buscar usuário"
        pick={{ on: (u) => u.userId === userId, onPick: (u) => setUserId(u.userId) }}
        empty="Nenhum usuário fora desta organização."
        per={5}
      />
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
      <p className="text-xs text-muted-foreground">{JOIN_HINT}</p>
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
}: {
  orgId: string;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
  groups: OrgGroup[];
  onDone: () => void;
}) {
  const [email, setEmail] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const [inGroups, setInGroups] = useState<string[]>([]);
  const mail = useMail();
  const [chosen, setDelivery] = useState<Delivery | null>(null);
  const delivery = chosen === "link" || !mail ? "link" : "email";
  return (
    <FormDialog
      trigger="Convidar membro"
      create
      title="Convidar membro"
      submitLabel={delivery === "email" ? "Enviar convite" : "Criar convite"}
      submit={async () => {
        const r = await unwrap(
          client.POST("/admin/orgs/{id}/invitations", {
            params: { path: { id: orgId } },
            body: { email, orgRole, roleIds: [], groupIds: inGroups, delivery },
          }),
        );
        announceLink(r, r.email, { ...INVITE_LINK, asked: delivery === "email" });
      }}
      onDone={() => (setEmail(""), setInGroups([]), setDelivery(null), onDone())}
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
        apps={appIds.map((a) => ({ id: a, name: appName(a), iconUrl: null, roles: roles[a] === undefined ? [] : roles[a] }))}
        value={inGroups}
        onChange={setInGroups}
      />
      <DeliveryField value={delivery} onChange={setDelivery} />
    </FormDialog>
  );
}

type Org = Res<"/admin/orgs/{id}", "get">;

/** Edit the data: behind one "⋯" in the header (suspend and delete are in the danger zone). */
function OrgActions({ org: o, act, reload }: { org: Org; act: ReturnType<typeof useAct>; reload: () => void }) {
  const can = useCan();
  const [open, setOpen] = useState<"edit" | null>(null);
  const actions: RowAction[] = can("orgs:update") ? [{ label: "Editar dados", icon: <PencilIcon />, onSelect: () => setOpen("edit") }] : [];
  if (!actions.length) return null;
  return (
    <>
      <RowActions label={`Ações de ${o.name}`} actions={actions} disabled={act.busy} className="size-9" />
      {open === "edit" && <EditOrg id={o.id} name={o.name} onClose={() => setOpen(null)} onDone={reload} />}
    </>
  );
}

/** Suspend or reactivate, delete: each asks first. */
function OrgDanger({ org: o, act, reload }: { org: Org; act: ReturnType<typeof useAct>; reload: () => void }) {
  const can = useCan();
  const [deleting, setDeleting] = useState(false);
  const p = { params: { path: { id: o.id } } };
  const suspended = o.status === "SUSPENDED";
  const toggle = async () => {
    // suspending stops every member of the org at once: it asks first (reactivating does not)
    if (
      !suspended &&
      !(await askConfirm(
        `Suspender ${o.name}? Ninguém da organização entra nos aplicativos e as sessões dos membros são encerradas até reativar.`,
        { actionLabel: "Suspender", danger: true, icon: <PauseCircleIcon /> },
      ))
    )
      return;
    act.run(() => unwrap(suspended ? client.POST("/admin/orgs/{id}/unsuspend", p) : client.POST("/admin/orgs/{id}/suspend", p)), reload);
  };
  if (!can("orgs:suspend")) return null;
  return (
    <>
      <DangerZone>
        <DangerRow
          icon={suspended ? <PlayCircleIcon aria-hidden /> : <PauseCircleIcon aria-hidden />}
          title={suspended ? "Reativar a organização" : "Suspender a organização"}
          text={
            suspended
              ? "Os membros voltam a entrar nos aplicativos liberados."
              : "Ninguém da organização entra nos aplicativos e as sessões dos membros são encerradas até reativar."
          }
          action={
            <Button variant={suspended ? "default" : "destructive"} disabled={act.busy} onClick={toggle}>
              {suspended ? "Reativar" : "Suspender"}
            </Button>
          }
        />
        <DangerRow
          icon={<Trash2Icon aria-hidden />}
          title="Excluir esta organização"
          text="Apaga a organização, os grupos e os convites, e tira o acesso de todos os membros."
          action={
            <Button variant="danger" disabled={act.busy} onClick={() => setDeleting(true)}>
              Excluir organização
            </Button>
          }
        />
      </DangerZone>
      <OrgDeleteDialog org={o} open={deleting} onOpenChange={setDeleting} onDone={() => navigate(href("orgs"))} />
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
  const open = (tab: string) => (
    // only goes to another tab: a ghost button with an arrow, like every link-only button
    <Button size="sm" variant="ghost" onClick={() => onOpen(tab)}>
      Ver
      <ArrowRightIcon />
    </Button>
  );
  return (
    <div>
      <SettingsGroup title="Resumo" kv>
        <KvRow label="Membros" action={open("members")}>
          <span className="tabular-nums">{counts.members ?? "…"}</span>
          {counts.admins !== undefined && (
            <span className="text-muted-foreground">
              {" "}
              · {counts.admins} {counts.admins === 1 ? "administrador" : "administradores"}
            </span>
          )}
        </KvRow>
        {can("members:invite") && (
          <KvRow label="Convites pendentes" help="Convites que ainda esperam a pessoa aceitar." action={open("invites")}>
            <span className="tabular-nums">{counts.invites ?? "…"}</span>
          </KvRow>
        )}
        {can("catalog:read") && (
          <KvRow label="Aplicativos liberados" help="Os membros só entram nos aplicativos liberados aqui." action={open("apps")}>
            <span className="tabular-nums">{counts.apps ?? "…"}</span>
          </KvRow>
        )}
        <KvRow label="Criada em">{when(o.createdAt)}</KvRow>
      </SettingsGroup>
      <SettingsGroup title="Login" description="Como os membros entram nos aplicativos." kv>
        <KvRow
          label="Segundo fator"
          help="Vale para entrar em qualquer aplicativo desta organização."
          action={
            <span className="flex items-center gap-2">
              {!canUpdate && <LockedTip reason="Você não tem a permissão de mudar a organização (orgs:update)." />}
              <Switch
                id={mfaId}
                aria-label="Exigir segundo fator de todos os membros"
                checked={o.requireMfa}
                disabled={act.busy || !canUpdate}
                onCheckedChange={(v) => act.run(() => unwrap(client.PATCH("/admin/orgs/{id}", { ...p, body: { requireMfa: v } })), reload)}
              />
            </span>
          }
        >
          {o.requireMfa ? "Exigido de todos os membros" : "Não exigido"}
        </KvRow>
      </SettingsGroup>
      <OrgDanger org={o} act={act} reload={reload} />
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
  const [q, setQ] = useUrlState("q.convites");
  const [urlFilters, setFilters] = useUrlFilters({ state: first }, "convites.");
  const filters = known(urlFilters, INVITE_FILTERS);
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
/** One member, in a modal: their role and suspension, their access to each app and their groups; remove at the bottom. */
export function MemberModal({
  orgId,
  m,
  reload,
  onAccess,
  onGone,
  appIds,
  appName,
  roles,
}: {
  orgId: string;
  m: Member;
  reload: () => void;
  /** their groups or their own access changed */
  onAccess: () => void;
  onGone: () => void;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const can = useCan();
  const act = useAct();
  const mp = { params: { path: { id: orgId, memberId: m.id } } };
  const canAccess = can("access:assign") && (can("access:assign_all") || m.orgRole !== "OWNER");
  const canManage = can("members:manage") && (can("members.roles:manage") || m.orgRole === "MEMBER");
  const active = m.status === "ACTIVE";
  const who = m.name || m.email;
  const left = integratedLeft(appIds.filter((a) => roles[a] === null).map(appName));
  const suspend = async (on: boolean) => {
    if (
      on &&
      !(await askConfirm(
        `Suspender ${who}? A pessoa deixa de entrar pelo Aegis nos aplicativos desta organização até ser reativada${left}.`,
      ))
    )
      return;
    act.run(
      () =>
        unwrap(
          on
            ? client.POST("/admin/orgs/{id}/members/{memberId}/suspend", mp)
            : client.POST("/admin/orgs/{id}/members/{memberId}/unsuspend", mp),
        ),
      reload,
    );
  };
  const remove = async () =>
    (await askConfirm(`Remover ${who} da organização? A pessoa não entra mais pelo Aegis nos aplicativos desta organização${left}.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}", mp)),
      () => (notify("success", `${who} saiu da organização.`), onGone(), reload()),
    );
  return (
    <div className="grid gap-4">
      <ActionError error={act.error} />
      <Tabs defaultValue="role" className={MODAL_TABS}>
        <TabsList className="-mx-5 px-5">
          <TabsTrigger value="role">Papel</TabsTrigger>
          <TabsTrigger value="apps">Aplicativos</TabsTrigger>
          <TabsTrigger value="groups">Grupos</TabsTrigger>
        </TabsList>
        <TabsContent value="role">
          <ul className={cn(cardClass, "overflow-hidden")}>
            <SettingsRow
              icon={<ShieldIcon />}
              title="Papel na organização"
              labelFor={`role-${m.id}`}
              hint={ROLE_HINT[m.orgRole as OrgRole]}
              action={
                can("members.roles:manage") ? (
                  <Select
                    value={m.orgRole}
                    disabled={act.busy}
                    onValueChange={(v) =>
                      act.run(
                        () => unwrap(client.PATCH("/admin/orgs/{id}/members/{memberId}", { ...mp, body: { orgRole: v as OrgRole } })),
                        reload,
                      )
                    }
                  >
                    <SelectTrigger id={`role-${m.id}`} className="h-8 w-40">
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
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    {ORG_ROLE_LABEL[m.orgRole as OrgRole] ?? m.orgRole}
                    <LockedTip reason="Você não tem a permissão de mudar papéis (members.roles:manage)." />
                  </span>
                )
              }
            />
            {canManage && (
              <SettingsRow
                icon={<PauseCircleIcon />}
                title="Suspenso"
                labelFor={`susp-${m.id}`}
                hint="Não entra em nenhum aplicativo desta organização."
                tone={active ? undefined : "warning"}
                action={<Switch id={`susp-${m.id}`} checked={!active} disabled={act.busy} onCheckedChange={suspend} />}
              />
            )}
          </ul>
        </TabsContent>
        <TabsContent value="apps" className={canAccess ? undefined : "flex flex-col"}>
          {canAccess ? (
            <MemberApps orgId={orgId} member={m} appIds={appIds} appName={appName} roles={roles} onChange={onAccess} />
          ) : (
            <Empty bare icon={<LockIcon />} hint="Falta a permissão access:assign.">
              Você não pode mudar o acesso desta pessoa
            </Empty>
          )}
        </TabsContent>
        <TabsContent value="groups" className={canAccess ? undefined : "flex flex-col"}>
          {canAccess ? (
            <GroupPills orgId={orgId} memberId={m.id} who={who} onChange={onAccess} />
          ) : (
            <Empty bare icon={<LockIcon />} hint="Falta a permissão access:assign.">
              Você não pode mudar o acesso desta pessoa
            </Empty>
          )}
        </TabsContent>
      </Tabs>
      <div className="-mx-5 -mb-4.5 flex justify-between border-t px-5 py-3">
        {canManage ? (
          <Button
            variant="destructive"
            className="border border-destructive/30 hover:border-destructive/50"
            disabled={act.busy}
            onClick={remove}
          >
            Remover da organização
          </Button>
        ) : (
          <span />
        )}
        <DialogClose asChild>
          <Button variant="outline">Fechar</Button>
        </DialogClose>
      </div>
    </div>
  );
}

function Members({
  orgId,
  onChanged,
  rolesError,
  appIds,
  appName,
  roles,
  groups,
  onGroups,
  addsExisting,
  attention,
}: {
  orgId: string;
  groups: OrgGroup[];
  /** someone entered or left a group: the counts are read again */
  onGroups: () => void;
  /** may add an account without an invitation (members:invite in Aegis, and the list of users) */
  addsExisting: boolean;
  /** the filter on when the page opens */
  attention?: Attention;
  /** a member joined or left: the tab's count is read again */
  onChanged: () => void;
  rolesError: unknown;
  appIds: string[];
  appName: (id: string) => string;
  roles: RolesByApp;
}) {
  const can = useCan();
  // the member on screen, kept here: a reload empties the list for a moment and must not close the modal
  const [openMember, setOpenMember] = useState<Member>();
  const [filter, setFilter] = useState<MemberFilter>({ attention });
  const [q, setQ] = useUrlState("q.membros");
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
  const current = openMember && (shown?.find((m) => m.id === openMember.id) ?? openMember);
  const customCount = customTotal.data ?? 0;
  return (
    <div className="grid gap-3">
      <ErrorBanner error={members.error} onRetry={members.reload} />
      <ErrorBanner error={rolesError} />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar" label="Buscar membros" className="w-64 max-sm:flex-1" />
        <MemberFilters
          value={filter}
          onChange={setFilter}
          apps={appIds.map((a) => ({ id: a, name: appName(a) }))}
          groups={groups}
          customCount={customCount}
          canManage={can("members:manage")}
        />
        <span className="flex-1" />
        {addsExisting && <AddExisting orgId={orgId} memberUserIds={new Set((members.data ?? []).map((m) => m.userId))} onDone={reload} />}
        {can("members:invite") && (
          <Invite orgId={orgId} appIds={appIds} appName={appName} roles={roles} groups={groups} onDone={() => {}} />
        )}
      </div>
      <ListState
        loading={members.loading}
        empty={members.data?.length === 0 && !q.trim() && !activeFilters(filter) && "Nenhum membro."}
        what="membros"
      >
        <ul className={cn(cardClass, "overflow-hidden")}>
          {(shown ?? []).map((m) => (
            <SettingsRow
              key={m.id}
              avatar={<Avatar url={userAvatar(m.userId, m.avatarUpdatedAt)} name={m.name || m.email} seed={m.userId} size={36} round />}
              title={m.name || m.email}
              hint={m.status === "ACTIVE" ? m.email : `${MEMBER_STATUS_LABEL[m.status] ?? m.status} · ${m.email}`}
              tone={m.status === "ACTIVE" ? undefined : "warning"}
              action={
                <span className="flex items-center gap-2">
                  {m.customAccess && (
                    <Badge tone="warning" dot={false}>
                      exceções
                    </Badge>
                  )}
                  <span className="text-[13px] text-muted-foreground">{ORG_ROLE_LABEL[m.orgRole as OrgRole]}</span>
                </span>
              }
              onToggle={() => setOpenMember(m)}
            />
          ))}
          {!shown?.length && <SettingsRow title={q.trim() ? `Nenhum resultado para “${q}”.` : "Ninguém com esses filtros."} />}
        </ul>
        <LoadMore
          shown={members.items.length}
          total={members.total}
          noun="membros"
          hasMore={members.hasMore}
          busy={members.loadingMore}
          onMore={members.loadMore}
        />
      </ListState>
      <Dialog open={!!current} onOpenChange={(o) => !o && setOpenMember(undefined)}>
        {current && (
          <DialogContent
            icon={
              <Avatar
                url={userAvatar(current.userId, current.avatarUpdatedAt)}
                name={current.name || current.email}
                seed={current.userId}
                size={36}
                round
              />
            }
            title={current.name || current.email}
            subtitle={current.email}
            className={WIDE_MODAL}
          >
            <DialogBody>
              <MemberModal
                key={current.id}
                orgId={orgId}
                m={current}
                reload={reload}
                onGone={() => setOpenMember(undefined)}
                appIds={appIds}
                appName={appName}
                roles={roles}
                onAccess={() => (members.reload(), onGroups())}
              />
            </DialogBody>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

type CardApp = { id: string; name: string; slug: string; iconUrl: string | null; kind?: AppKind };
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
  const id = `managed-${orgId}-${a.id}`;
  return (
    <SettingsRow
      sub
      icon={<Settings2Icon />}
      title="Gerencia os membros daqui"
      labelFor={can("orgs.entitlements:manage") ? id : undefined}
      hint={a.suspendedByApp ? "Fechada pelo próprio aplicativo." : "O aplicativo adiciona e tira pessoas desta organização."}
      tone={a.suspendedByApp ? "warning" : undefined}
      action={
        can("orgs.entitlements:manage") ? (
          <Switch id={id} checked={a.managed} disabled={act.busy} onCheckedChange={toggle} />
        ) : (
          <span className="text-sm">{a.managed ? "Sim" : "Não"}</span>
        )
      }
    />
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
  const [asking, setAsking] = useState(false);
  const integrated = (link ?? a).kind === "INTEGRATED";
  return (
    <>
      <SettingsRow
        avatar={<AppIcon id={a.id} url={a.iconUrl} name={a.name} size={36} />}
        title={a.name}
        hint={a.slug ? <span className="font-mono">{a.slug}</span> : undefined}
        action={
          can("orgs.entitlements:manage") ? (
            <Switch
              checked={on}
              disabled={act.busy}
              aria-label={`${on ? "Tirar" : "Liberar"} ${a.name}`}
              onCheckedChange={async (v) => {
                if (v && integrated) return setAsking(true); // who enters?
                // turning an app off takes it from every member of the org: it asks first
                if (
                  !v &&
                  !(await askConfirm(takeAppQuestion(a.name, integrated), {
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
                  reload,
                );
              }}
            />
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Switch checked={on} disabled aria-label={a.name} />
              <LockedTip reason="Você não tem a permissão de liberar aplicativos (orgs.entitlements:manage)." />
            </span>
          )
        }
      />
      <ReleaseDialog orgId={id} app={a} open={asking} onOpenChange={setAsking} reload={reload} />
      {on && link && integrated && <EveryoneRow orgId={id} app={link} act={act} reload={reload} />}
      {on && link && (link.provisioning || link.managed) && <ManagedByApp a={link} orgId={id} act={act} reload={reload} />}
    </>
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
        <ul className={cn(cardClass, "overflow-hidden")}>
          {/* every app of the catalog, as a row; the switch says whether this org may use it */}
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
        </ul>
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

const appChoices = (apps: Res<"/admin/orgs/{id}/apps", "get"> = [], roles: RolesByApp = {}): AppChoice[] =>
  apps.map((a) => ({
    id: a.id,
    name: a.name,
    iconUrl: a.iconUrl,
    roles: a.kind === "INTEGRATED" ? null : (roles[a.id] ?? []),
  }));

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
    return assigns ? loadRoles(entitled.data ?? []) : {};
  }, [(entitled.data ?? []).map((a) => a.id + a.kind).join(","), assigns]);

  const choices = appChoices(entitled.data, roles.data);

  const o = org.data;
  // the URL hash may name a tab and its first filter (a link from elsewhere): only known names count
  const [landing] = useState<Landing>(() => BY_HASH.get(location.hash.slice(1)) ?? { tab: "overview" });
  const [tab, setTab] = useState(landing.tab);

  if (isForbidden(org.error)) return <NoAccess what="esta organização" />;
  return (
    <CanContext.Provider value={can}>
      <LoadFailed l={org} shown={!!o} />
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
              appIds={appIds}
              appName={appName}
              roles={roles.data ?? {}}
              groups={groups.data ?? []}
              onGroups={groups.reload}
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
