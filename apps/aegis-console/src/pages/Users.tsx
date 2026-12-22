import { MailIcon, PauseCircleIcon, PlayCircleIcon, SearchXIcon, ShieldOffIcon, Trash2Icon, UserMinusIcon } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { activeCount, type FilterField, FilterMenu, type Filters } from "@/components/filter-menu";
import { ACTIVATION_LINK, type Delivery, DeliveryField, useInviteActions, usePasswordLinks } from "@/components/link-actions";
import { announceLink } from "@/components/link-host";
import { ListCount, LoadMore } from "@/components/load-more";
import { bandTab, TabCount } from "@/components/page-tabs";
import { type RowAction, RowActions } from "@/components/row-actions";
import { SelectAllBox, SelectBox } from "@/components/selection-bar";
import { SortHead, useSort } from "@/components/sort-head";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notify } from "@/components/ui/sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { UserDeleteDialog } from "@/components/user-delete";
import { UsersBulkDelete } from "@/components/users-bulk-delete";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { useMail } from "@/lib/mail";
import { usePagedList } from "@/lib/paged";
import { usePermissions } from "@/lib/perms";
import { type Selection, useSelection } from "@/lib/selection";
import { useUrlFilters, useUrlState } from "@/lib/url-state";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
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
  PageHeader,
  TextField,
  useAct,
  useLoad,
  when,
} from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativo", SUSPENDED: "Suspenso" };
const KIND_LABEL: Record<string, string> = { HUMAN: "Pessoa", SERVICE: "Serviço" };

/** The row menu of one user, with what this person may do: links, suspend or reactivate, reset factors, delete. */
function userActions(
  u: User,
  can: (permission: string) => boolean,
  links: RowAction[],
  toggle: (id: string, suspended: boolean) => void,
  resetFactors: (id: string, email: string) => void,
  onOrg: (u: User, mode: OrgMode) => void,
  /** absent: this person may not delete accounts */
  onDelete?: (u: User) => void,
): RowAction[] {
  const inOrgs = u.orgs.length > 0 && can("members:manage");
  return [
    ...links,
    ...(can("users:suspend")
      ? [
          {
            label: u.status === "SUSPENDED" ? "Reativar conta" : "Suspender conta",
            icon: u.status === "SUSPENDED" ? <PlayCircleIcon /> : <PauseCircleIcon />,
            danger: u.status !== "SUSPENDED",
            onSelect: () => toggle(u.id, u.status === "SUSPENDED"),
          },
        ]
      : []),
    ...(inOrgs
      ? [
          { label: "Suspender em uma organização…", icon: <PauseCircleIcon />, onSelect: () => onOrg(u, "suspend") },
          { label: "Remover de uma organização…", icon: <UserMinusIcon />, danger: true, onSelect: () => onOrg(u, "remove") },
        ]
      : []),
    ...(can("users.factors:reset")
      ? [{ label: "Redefinir segundo fator", icon: <ShieldOffIcon />, danger: true, onSelect: () => resetFactors(u.id, u.email) }]
      : []),
    ...(onDelete ? [{ label: "Excluir usuário…", icon: <Trash2Icon />, danger: true, onSelect: () => onDelete(u) }] : []),
  ];
}

type OrgMode = "suspend" | "remove";
/**
 * Suspend (or reactivate) a person in one of their orgs, or remove them from it: pick the org, read what happens,
 * confirm. The dialog is the confirmation; the button is off until an org is chosen and while the request runs.
 */
function OrgMembershipDialog({ u, mode, onClose, onDone }: { u: User; mode: OrgMode; onClose: () => void; onDone: () => void }) {
  const [orgId, setOrgId] = useState(u.orgs.length === 1 ? (u.orgs[0]?.id ?? "") : "");
  const act = useAct();
  const m = u.orgs.find((o) => o.id === orgId);
  const reactivate = mode === "suspend" && m?.status === "SUSPENDED";
  const who = u.name || u.email;
  const run = () => {
    if (!m) return;
    const mp = { params: { path: { id: m.id, memberId: m.memberId } } };
    act.run(
      () =>
        unwrap(
          mode === "remove"
            ? client.DELETE("/admin/orgs/{id}/members/{memberId}", mp)
            : reactivate
              ? client.POST("/admin/orgs/{id}/members/{memberId}/unsuspend", mp)
              : client.POST("/admin/orgs/{id}/members/{memberId}/suspend", mp),
        ),
      () => {
        notify(
          "success",
          mode === "remove"
            ? `${who} removido de ${m.name}.`
            : reactivate
              ? `${who} reativado em ${m.name}.`
              : `${who} suspenso em ${m.name}.`,
        );
        onClose();
        onDone();
      },
    );
  };
  const consequence =
    mode === "remove"
      ? "A pessoa perde o acesso aos aplicativos desta organização e sai dela. A conta continua existindo; para voltar, precisa de um novo convite."
      : reactivate
        ? "A pessoa volta a entrar nos aplicativos desta organização, com os papéis que tinha."
        : "A pessoa deixa de entrar nos aplicativos desta organização até ser reativada. As outras organizações dela não mudam.";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={mode === "remove" ? `Remover ${who} de uma organização` : `Suspender ${who} em uma organização`}
        icon={mode === "remove" ? <UserMinusIcon /> : <PauseCircleIcon />}
        tone="danger"
      >
        <DialogBody>
          <Field label="Organização">
            {(id) => (
              <Select value={orgId} onValueChange={setOrgId}>
                <SelectTrigger id={id}>
                  <SelectValue placeholder="Escolha a organização" />
                </SelectTrigger>
                <SelectContent>
                  {u.orgs.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      <span className="flex items-center gap-2">
                        <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={18} />
                        {o.name}
                        {o.status === "SUSPENDED" && <span className="text-xs text-muted-foreground">(suspenso)</span>}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
          {m && <p className="text-sm text-muted-foreground">{consequence}</p>}
          <FormErrorLine error={act.error} />
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant={reactivate ? "default" : "danger"} disabled={!m || act.busy} onClick={run}>
            {mode === "remove" ? "Remover" : reactivate ? "Reativar" : "Suspender"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OrgRole = "OWNER" | "ADMIN" | "MEMBER";
const ORG_ROLE_LABEL: Record<OrgRole, string> = { MEMBER: "Membro", ADMIN: "Administrador", OWNER: "Dono" };

const NO_ORG = "none";
/**
 * A new account: a name and an email. The organization is optional, and so is sending the activation link now: the row
 * menu and the person's page make one later. Nobody else ever picks the person's password.
 */
function NewUser({ onDone }: { onDone: () => void }) {
  const mail = useMail();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [orgId, setOrgId] = useState(NO_ORG);
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const [chosen, setDelivery] = useState<Delivery | null>(null);
  const delivery = chosen ?? (mail ? "email" : "link");
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200, sort: "name", dir: "asc" } } })), []);
  return (
    <FormDialog
      trigger="Novo usuário"
      create
      title="Novo usuário"
      description="A conta fica aguardando ativação até a pessoa abrir o link e escolher a senha."
      submitLabel="Criar usuário"
      submit={async () => {
        const r = await unwrap(
          client.POST("/admin/users", {
            body: { name, email, delivery, ...(orgId === NO_ORG ? {} : { org: { id: orgId, role: orgRole } }) },
          }),
        );
        notify(
          "success",
          "Usuário criado.",
          delivery === "none" ? { description: "Envie o link de ativação quando quiser, no menu da linha." } : {},
        );
        announceLink(r, r.email, { ...ACTIVATION_LINK, asked: delivery === "email" });
      }}
      onDone={() => (setName(""), setEmail(""), setOrgId(NO_ORG), setOrgRole("MEMBER"), setDelivery(null), onDone())}
    >
      <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField
        label="E-mail"
        name="email"
        type="email"
        required
        maxLength={254}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Field label="Organização (opcional)" name="org">
        {(id) => (
          <Select value={orgId} onValueChange={setOrgId}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_ORG}>Nenhuma</SelectItem>
              {(orgs.data?.items ?? [])
                .filter((o) => o.status === "ACTIVE")
                .map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      {orgId !== NO_ORG && (
        <Field label="Papel na organização" name="orgRole">
          {(id) => (
            <Select value={orgRole} onValueChange={(v) => setOrgRole(v as OrgRole)}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ORG_ROLE_LABEL) as OrgRole[]).map((r) => (
                  <SelectItem key={r} value={r}>
                    {ORG_ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
      <DeliveryField value={delivery} onChange={setDelivery} later />
    </FormDialog>
  );
}

const USER_FILTERS: FilterField[] = [
  {
    key: "status",
    label: "Situação",
    all: "Todas as situações",
    options: [
      ["ACTIVE", "Ativo"],
      ["PENDING", "Aguardando ativação"],
      ["SUSPENDED", "Suspenso"],
    ],
  },
  {
    key: "kind",
    label: "Tipo",
    all: "Todos os tipos",
    options: [
      ["HUMAN", "Pessoa"],
      ["SERVICE", "Serviço"],
    ],
  },
];

/** accounts that may be left over; about every organization, so only who sees them all filters by it */
const USAGE_FILTER: FilterField = {
  key: "usage",
  label: "Uso",
  all: "Qualquer uso",
  options: [
    ["no_org", "Sem organização"],
    ["no_app", "Sem aplicativo"],
    ["unused", "Sem uso há 90 dias"],
  ],
};
/** the overview links to the accounts with no organization */
const landing = (): Filters => (window.location.hash === "#sem-organizacao" ? { usage: "no_org" } : {});

/** The two tabs of the page: the accounts, and the invitations not accepted yet (every org's, or the chosen one's). */
export default function Users() {
  const scope = useOrgScope();
  const [tab, setTab] = useUrlState("aba", "users");
  const [tick, setTick] = useState(0);
  // how many accounts exist (in the chosen org, with "Ver como"): never the search or the table's filters
  const total = useLoad(
    () => unwrap(client.GET("/admin/users", { params: { query: { limit: 1, orgId: scope ?? undefined } } })).then((p) => p.total),
    [scope, tick],
  );
  const pending = useLoad(
    () =>
      unwrap(client.GET("/admin/invitations", { params: { query: { limit: 1, state: "pending", orgId: scope ?? undefined } } })).then(
        (p) => p.total,
      ),
    [scope, tick],
  );
  const { can, loaded } = usePermissions(null); // accounts are not of one org, whatever is chosen
  // the person's page and the account actions reach every company and session: only with the permission in Aegis
  const staff = can("users:read");
  return (
    <>
      <PageHeader
        title="Usuários"
        description="As contas de todas as organizações. Cada pessoa tem uma conta só, mesmo estando em várias organizações."
      >
        {can("users:create") && <NewUser onDone={() => setTick((t) => t + 1)} />}
      </PageHeader>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4 gap-6 border-b">
          <TabsTrigger value="users" className={bandTab}>
            Usuários <TabCount n={total.data} />
          </TabsTrigger>
          {!pending.error && (
            <TabsTrigger value="invites" className={bandTab}>
              Convites pendentes <TabCount n={pending.data} />
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="users">
          {loaded && <UserList scope={scope} tick={tick} staff={staff} onChanged={() => setTick((t) => t + 1)} />}
        </TabsContent>
        <TabsContent value="invites">
          <InviteList scope={scope} tick={tick} onChanged={() => setTick((t) => t + 1)} />
        </TabsContent>
      </Tabs>
    </>
  );
}

type Invite = Res<"/admin/invitations", "get">["items"][number];
const INVITE_STATE = {
  accepted: { label: "Aceito", tone: "success" },
  expired: { label: "Expirado", tone: "neutral" },
  canceled: { label: "Cancelado", tone: "neutral" },
  pending: { label: "Pendente", tone: "warning" },
} as const;
/** One invitation: who, where, as what, and where it stands; the row opens the org's "Convites" tab. */
function InviteRow({ i, showOrg, actions, busy }: { i: Invite; showOrg: boolean; actions: RowAction[]; busy: boolean }) {
  const st = i.acceptedAt ? "accepted" : i.revokedAt ? "canceled" : Date.parse(i.expiresAt) < Date.now() ? "expired" : "pending";
  const validity = i.acceptedAt
    ? `aceito em ${when(i.acceptedAt)}`
    : i.revokedAt
      ? `cancelado em ${when(i.revokedAt)}`
      : `${st === "expired" ? "expirou" : "expira"} em ${when(i.expiresAt)}`;
  return (
    <TableRow href={`${href("orgs", i.orgId)}#convites`}>
      <TableCell className="font-medium">{i.email}</TableCell>
      {showOrg && <TableCell>{i.orgName}</TableCell>}
      <TableCell>{ORG_ROLE_LABEL[i.orgRole] ?? i.orgRole}</TableCell>
      <TableCell>
        <Badge tone={INVITE_STATE[st].tone}>{INVITE_STATE[st].label}</Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">{validity}</TableCell>
      <TableCell>
        {actions.length > 0 && <RowActions label={`Ações do convite de ${i.email}`} disabled={busy} actions={actions} />}
      </TableCell>
    </TableRow>
  );
}

/** Every organization's invitations (or the chosen org's): newest first, searched and filtered on the server. */
function InviteList({ scope, tick, onChanged }: { scope: string | null; tick: number; onChanged: () => void }) {
  // the invitations' params start with "c." (convites): the accounts' list keeps the plain ones
  const [q, setQ] = useUrlState("c.q");
  const [filters, setFilters] = useUrlFilters({ state: "pending" }, "c.f.");
  const state = filters.state as "pending" | "accepted" | "expired" | "canceled" | undefined;
  const list = usePagedList(
    (a) => unwrap(client.GET("/admin/invitations", { params: { query: { ...a, state, orgId: scope ?? undefined } } })),
    [scope, state, tick],
    q,
  );
  const invite = useInviteActions(onChanged);
  return (
    <>
      <ErrorBanner error={list.error} onRetry={list.reload} />
      <ActionError error={invite.act.error} />
      <TableToolbar>
        <div className="flex items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar por e-mail..." />
          <FilterMenu
            fields={[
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
            ]}
            value={filters}
            onChange={setFilters}
          />
        </div>
        <ListCount shown={list.items.length} total={list.total} noun="convites" />
      </TableToolbar>
      {list.loading ? (
        <Loading what="convites" />
      ) : list.items.length === 0 ? (
        <Empty icon={<MailIcon />}>{q.trim() ? `Nenhum convite para “${q}”.` : "Nenhum convite com esses filtros."}</Empty>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                {!scope && <TableHead>Organização</TableHead>}
                <TableHead>Papel</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Validade</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((i) => (
                <InviteRow key={i.id} i={i} showOrg={!scope} actions={invite.actions(i)} busy={invite.act.busy} />
              ))}
            </TableBody>
          </Table>
          <LoadMore
            shown={list.items.length}
            total={list.total}
            noun="convites"
            hasMore={list.hasMore}
            busy={list.loadingMore}
            onMore={list.loadMore}
          />
        </>
      )}
    </>
  );
}

type User = Res<"/admin/users", "get">["items"][number];
const CHIPS = 2;
/** The orgs a person is in: the first two as chips that open the org (icon and name), the rest as "+N" with their names on hover. */
function OrgChips({ orgs }: { orgs: User["orgs"] }) {
  if (orgs.length === 0) return <span className="text-muted-foreground">nenhuma</span>;
  const rest = orgs.slice(CHIPS);
  return (
    <span className="flex max-w-80 flex-wrap items-center gap-1">
      {orgs.slice(0, CHIPS).map((o) => (
        // a soft tint (not a surface color): it reads the same on a plain row and on a hovered one
        <a
          key={o.id}
          href={href("orgs", o.id)}
          title={`Abrir ${o.name}`}
          className="inline-flex h-6 max-w-44 items-center gap-1.5 rounded-md bg-foreground/8 pr-2 pl-1 text-xs transition-colors hover:bg-foreground/14"
        >
          <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={18} />
          <span className="truncate">{o.name}</span>
        </a>
      ))}
      {rest.length > 0 && (
        <Tip text={rest.map((o) => o.name).join(", ")}>
          <span className="inline-flex h-6 items-center rounded-md bg-foreground/8 px-1.5 text-xs text-muted-foreground tabular-nums">
            +{rest.length}
          </span>
        </Tip>
      )}
    </span>
  );
}
/** No rows: none at all, or none for this search or these filters. */
function NoUsers({ q, filtered }: { q: string; filtered: boolean }) {
  if (q.trim()) return <Empty icon={<SearchXIcon />}>Nenhum resultado para “{q}”.</Empty>;
  if (filtered) return <Empty icon={<SearchXIcon />}>Ninguém com esses filtros.</Empty>;
  return <Empty>Nenhum usuário.</Empty>;
}

/** The accounts table: the sortable headers and one row per account. */
function AccountStatus({ u }: { u: User }) {
  if (u.status === "ACTIVE" && !u.activated) return <Badge tone="warning">Aguardando ativação</Badge>;
  return <Badge variant={u.status === "ACTIVE" ? "outline" : "destructive"}>{STATUS_LABEL[u.status] ?? u.status}</Badge>;
}

function UserTable({
  users,
  sort,
  busy,
  actions,
  staff,
  sel,
}: {
  users: User[];
  sort: ReturnType<typeof useSort<"createdAt" | "email" | "name">>;
  busy: boolean;
  actions: (u: User) => RowAction[];
  /** an org owner sees their company's people: no link to the person's page, no account actions */
  staff: boolean;
  /** absent: this person may not delete accounts */
  sel?: Selection;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {sel && (
            <TableHead className="w-10">
              <SelectAllBox sel={sel} label="Selecionar todos os usuários da lista" />
            </TableHead>
          )}
          <SortHead field="name" sort={sort}>
            Nome
          </SortHead>
          <SortHead field="email" sort={sort}>
            E-mail
          </SortHead>
          <TableHead>Organizações</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Status</TableHead>
          {staff && <TableHead>Último uso</TableHead>}
          <SortHead field="createdAt" sort={sort}>
            Criado em
          </SortHead>
          <TableHead>
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((u) => (
          <TableRow key={u.id} href={staff ? href("users", u.id) : undefined}>
            {sel && (
              <TableCell>
                <SelectBox sel={sel} id={u.id} label={`Selecionar ${u.email}`} />
              </TableCell>
            )}
            {/* the picture (or the initials made from the name) goes with the name */}
            <TableCell>
              <span className="flex items-center gap-2.5">
                <Avatar url={userAvatar(u.id, u.avatarUpdatedAt)} name={u.name || u.email} seed={u.id} size={22} round />
                {staff ? (
                  <a href={href("users", u.id)} className="font-medium">
                    {u.name || u.email}
                  </a>
                ) : (
                  <span className="font-medium">{u.name || u.email}</span>
                )}
              </span>
            </TableCell>
            <TableCell className="text-muted-foreground">{u.email}</TableCell>
            <TableCell>
              <OrgChips orgs={u.orgs} />
            </TableCell>
            <TableCell>{KIND_LABEL[u.kind] ?? u.kind}</TableCell>
            <TableCell>
              <AccountStatus u={u} />
            </TableCell>
            {staff && <TableCell className="text-muted-foreground">{u.lastSeenAt ? when(u.lastSeenAt) : "nunca"}</TableCell>}
            <TableCell>{when(u.createdAt)}</TableCell>
            <TableCell>
              {staff && actions(u).length > 0 && <RowActions label={`Ações de ${u.email}`} disabled={busy} actions={actions(u)} />}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** The filters of the list: the organization only when none is chosen in the top bar, the usage only for who sees every user. */
function userFilters(staff: boolean, scope: string | null, orgs: { id: string; name: string }[] = []): FilterField[] {
  const common = staff ? [...USER_FILTERS, USAGE_FILTER] : USER_FILTERS;
  if (scope) return common;
  return [
    {
      key: "org",
      label: "Organização",
      all: "Todas as organizações",
      search: "Buscar organização...",
      options: orgs.map((o) => [o.id, o.name] as const),
    },
    ...common,
  ];
}

/** The accounts: sorted by a click on a column, filtered by status and kind, 50 at a time as the list scrolls. */
function UserList({
  scope,
  tick,
  staff,
  onChanged,
}: {
  scope: string | null;
  tick: number;
  staff: boolean;
  /** accounts were deleted: the list and the count on the tab load again */
  onChanged: () => void;
}) {
  const [q, setQ] = useUrlState("q");
  const sort = useSort<"createdAt" | "email" | "name">({ sort: "createdAt", dir: "desc" }, ["createdAt"]);
  const [filters, setFilters] = useUrlFilters(staff ? landing() : {});
  const orgs = useLoad(
    () => unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200, sort: "name", dir: "asc" } } })).then((p) => p.items),
    [],
  );
  const fields = userFilters(staff, scope, orgs.data);
  // scoped: only members of the chosen org
  const users = usePagedList(
    (a) =>
      unwrap(
        client.GET("/admin/users", {
          params: {
            query: {
              ...a,
              sort: sort.sort,
              dir: sort.dir,
              orgId: scope ?? filters.org,
              status: filters.status as "ACTIVE" | "SUSPENDED" | "PENDING" | undefined,
              kind: filters.kind as "HUMAN" | "SERVICE" | undefined,
              usage: filters.usage as "no_org" | "no_app" | "unused" | undefined,
            },
          },
        }),
      ),
    [scope, sort.sort, sort.dir, filters, tick],
    q,
  );
  const act = useAct();
  const shown = users.data;
  const toggle = async (id: string, suspended: boolean) => {
    const who = users.items.find((u) => u.id === id)?.email ?? "esta pessoa";
    if (
      !suspended &&
      !(await askConfirm(
        `Suspender a conta de ${who}? A pessoa não entra em nenhum aplicativo, de nenhuma organização, e as sessões dela são encerradas até reativar.`,
      ))
    )
      return;
    act.run(
      () =>
        unwrap(
          suspended
            ? client.POST("/admin/users/{id}/unsuspend", { params: { path: { id } } })
            : client.POST("/admin/users/{id}/suspend", { params: { path: { id } } }),
        ),
      users.reload,
    );
  };
  const links = usePasswordLinks();
  const { can } = usePermissions(null);
  const [orgAction, setOrgAction] = useState<{ u: User; mode: OrgMode } | null>(null);
  const sel = useSelection(users.items.map((u) => u.id));
  const mayDelete = staff && can("users:delete");
  const [deleting, setDeleting] = useState<User | null>(null);
  const resetFactors = async (id: string, email: string) => {
    if (
      !(await askConfirm(
        `Redefinir o segundo fator de ${email}? As chaves de acesso, o app autenticador e os códigos de recuperação dessa pessoa serão excluídos, o Google será desconectado, e ela sairá de todas as sessões. Antes, confirme quem está pedindo: quem tiver a senha cadastra um novo.`,
      ))
    )
      return;
    act.run(() => unwrap(client.POST("/admin/users/{id}/reset-factors", { params: { path: { id } }, body: null })));
  };

  if (isForbidden(users.error)) return <NoAccess what="os usuários" />;
  return (
    <>
      <ErrorBanner error={users.error} onRetry={users.reload} />
      <ActionError error={act.error} />
      <ActionError error={links.act.error} />
      {/* the search and the filters stay while loading, so a new filter never makes them jump */}
      <TableToolbar hidden={sel.count > 0}>
        <div className="flex items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar por nome ou e-mail..." />
          <FilterMenu fields={fields} value={filters} onChange={setFilters} />
        </div>
        <ListCount shown={users.items.length} total={users.total} noun="usuários" />
      </TableToolbar>
      {mayDelete && (
        <UsersBulkDelete sel={sel} emailOf={(id) => users.items.find((u) => u.id === id)?.email ?? id} act={act} onDone={onChanged} />
      )}
      {users.loading ? (
        <Loading what="usuários" />
      ) : !shown?.length ? (
        <NoUsers q={q} filtered={activeCount(filters) > 0} />
      ) : (
        <>
          <UserTable
            users={shown ?? []}
            sort={sort}
            busy={act.busy || links.act.busy}
            staff={staff}
            sel={mayDelete ? sel : undefined}
            actions={(u) =>
              userActions(
                u,
                can,
                can("users.password:reset") ? links.actions(u) : [],
                toggle,
                resetFactors,
                (user, mode) => setOrgAction({ u: user, mode }),
                mayDelete ? setDeleting : undefined,
              )
            }
          />
          {deleting && <UserDeleteDialog user={deleting} open onOpenChange={(o) => !o && setDeleting(null)} act={act} onDone={onChanged} />}
          {orgAction && (
            <OrgMembershipDialog u={orgAction.u} mode={orgAction.mode} onClose={() => setOrgAction(null)} onDone={users.reload} />
          )}
          <LoadMore
            shown={users.items.length}
            total={users.total}
            noun="usuários"
            hasMore={users.hasMore}
            busy={users.loadingMore}
            onMore={users.loadMore}
          />
        </>
      )}
    </>
  );
}
