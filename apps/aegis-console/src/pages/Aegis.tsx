// Who may act in Aegis itself: the people, the access groups, and what each role may do inside its own company.
import type { paths } from "@aegis/contracts";
import { CrownIcon, PencilIcon, PlusIcon, ShieldCheckIcon, UserIcon, UsersIcon, XIcon } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { count, GROUP_NAME_MAX, RowText } from "@/components/access-parts";
import {
  AegisAccess,
  type AegisGroup,
  type AegisPerson,
  asKeys,
  levelOf,
  NewAegisGroup,
  PermTable,
  useAegis,
} from "@/components/aegis-access";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { usePage } from "@/components/list-pager";
import { PendingBar } from "@/components/pending-bar";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { SystemEmail, SystemFeedback, SystemLinks, type SystemSettings } from "@/components/system-settings";
import { Button, IconButton } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { notify } from "@/components/ui/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { COMPANY_KEYS, changes, flip } from "@/lib/aegis-perms";
import { userAvatar } from "@/lib/avatar";
import { useDebounced } from "@/lib/search";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useLeaveGuard } from "../router";
import { ActionError, ErrorBanner, FormErrorLine, isForbidden, Loading, NoAccess, PageError, useAct, useLoad } from "../ui";

type Data = { people: AegisPerson[]; groups: AegisGroup[] };
type Someone = { userId: string; name: string; email: string; avatarUpdatedAt: string | null };
const label = (p: Someone) => p.name || p.email;

export default function Aegis() {
  const data = useAegis();
  const [tab, setTab] = useState("access");
  const sys = useLoad(() => unwrap(client.GET("/admin/settings")), []);
  const [saved, setSaved] = useState<SystemSettings>();
  const settings = saved ?? sys.data;
  if (isForbidden(data.error)) return <NoAccess what="o acesso ao Aegis" />;
  if (data.error && !data.loading) return <PageError error={data.error} onRetry={data.reload} />;
  if (!data.data) return <Loading what="acesso ao Aegis" shape="page" />;
  const d = data.data;
  const sections = [
    { id: "access", group: "Sistema", label: "Acesso", n: d.people.length, hint: "Quem pode mexer no Aegis e o que cada um pode." },
    // only full access reads the settings: for anyone else the group does not show
    ...(sys.data
      ? [
          { id: "email", group: "Sistema", label: "E-mail", hint: "O servidor que envia os e-mails do Aegis." },
          { id: "links", group: "Sistema", label: "Links do login", hint: "Os links de ajuda e privacidade embaixo da tela de login." },
          { id: "feedback", group: "Sistema", label: "Feedback", hint: "Para onde vai o que as pessoas mandam pelo botão de feedback." },
        ]
      : []),
  ];
  const cur = sections.find((x) => x.id === tab) ?? sections[0]!;
  return (
    <div className="flex flex-col gap-8 md:flex-row">
      {/* the sections of Aegis, like a settings menu; on a phone a row on top */}
      <nav aria-label="Seções do Aegis" className="flex shrink-0 gap-1 overflow-x-auto md:w-52 md:flex-col md:gap-6">
        <h1 className="sr-only">Aegis</h1>
        {[...new Set(sections.map((x) => x.group))].map((g) => (
          <div key={g} className="flex gap-1 md:flex-col">
            {g && (
              <div className="hidden px-2.5 pb-2 text-[11px] font-medium tracking-wider text-muted-foreground/70 uppercase md:block">
                {g}
              </div>
            )}
            {sections
              .filter((x) => x.group === g)
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-current={x.id === cur.id ? "page" : undefined}
                  onClick={() => setTab(x.id)}
                  className={cn(
                    "flex shrink-0 items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-muted-foreground hover:text-foreground",
                    x.id === cur.id && "bg-muted font-medium text-foreground",
                  )}
                >
                  {x.label}
                  {x.n !== undefined && <span className="text-xs tabular-nums text-muted-foreground">{x.n}</span>}
                </button>
              ))}
          </div>
        ))}
      </nav>
      <section className="min-w-0 flex-1">
        <div className="mb-10 px-4">
          <h2 className="text-xl font-semibold">{cur.label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{cur.hint}</p>
        </div>
        {cur.id === "access" && (
          <div>
            <People d={d} reload={data.reload} />
            <Groups d={d} reload={data.reload} />
            <CompanyRoles />
          </div>
        )}
        {settings && cur.id === "email" && <SystemEmail key={JSON.stringify(settings)} s={settings} onChange={setSaved} />}
        {settings && cur.id === "links" && <SystemLinks key={JSON.stringify(settings)} s={settings} onChange={setSaved} />}
        {settings && cur.id === "feedback" && <SystemFeedback key={JSON.stringify(settings)} s={settings} onChange={setSaved} />}
      </section>
    </div>
  );
}

/** An existing account, found by the API's search. No invitation: the access counts on the person's next request. */
function AddPerson({ inside, onPick }: { inside: Set<string>; onPick: (p: Someone) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const search = useDebounced(q.trim());
  const users = useLoad(
    () =>
      open
        ? unwrap(client.GET("/admin/users", { params: { query: { limit: 50, kind: "HUMAN", q: search || undefined } } })).then(
            (p) => p.items,
          )
        : Promise.resolve(undefined),
    [open, search],
  );
  const found = (users.data ?? []).filter((u) => !inside.has(u.id)).slice(0, 8);
  return (
    <>
      <Button size="sm" variant="default" onClick={() => (setQ(""), setOpen(true))}>
        <PlusIcon />
        Adicionar pessoa
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Adicionar pessoa" description="Escolha uma conta que já existe. Não há convite: o acesso vale na hora.">
          <DialogBody>
            <FormErrorLine error={users.error} />
            <SearchInput value={q} onChange={setQ} label="Buscar usuário" placeholder="Buscar por nome ou e-mail..." className="w-full" />
            <div className="mt-3 grid max-h-72 gap-0.5 overflow-y-auto">
              {found.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-surface-2"
                  onClick={() => {
                    setOpen(false);
                    onPick({ userId: u.id, name: u.name, email: u.email, avatarUpdatedAt: u.avatarUpdatedAt });
                  }}
                >
                  <Avatar url={userAvatar(u.id, u.avatarUpdatedAt)} name={u.name || u.email} seed={u.id} size={28} round />
                  <RowText title={u.name || u.email} sub={u.email} />
                </button>
              ))}
              {!found.length && (
                <p className="px-2.5 py-3 text-sm text-muted-foreground">
                  {users.loading ? "Carregando..." : "Ninguém encontrado. Crie a conta em Usuários."}
                </p>
              )}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** the editor under an open row */
const RowPanel = ({ children }: { children: React.ReactNode }) => <li className="settings-row px-4 pt-2 pb-5">{children}</li>;
const PER = 8;
const wide = "w-[min(46rem,calc(100vw-2rem))] max-w-none sm:max-w-none";
const matches = (p: Someone, q: string) => !q || label(p).toLowerCase().includes(q) || p.email.toLowerCase().includes(q);

function People({ d, reload }: { d: Data; reload: () => void }) {
  const [open, setOpen] = useState<string>();
  /** chosen in "Adicionar pessoa", with no access yet: in the list until the first "Aplicar" */
  const [added, setAdded] = useState<Someone>();
  const [q, setQ] = useState("");
  const extra = added && !d.people.some((p) => p.userId === added.userId) ? [added] : [];
  const list: Someone[] = [...extra, ...d.people];
  const found = list.filter((p) => matches(p, q.trim().toLowerCase()));
  const page = usePage(found, PER);
  const who = list.find((p) => p.userId === open);
  const person = who && d.people.find((x) => x.userId === who.userId);
  const act = useAct();
  const close = () => (setOpen(undefined), setAdded(undefined));
  const leave = async (w: Someone) => {
    if (!d.people.some((p) => p.userId === w.userId))
      return (await askConfirm(`Tirar ${label(w)} da lista? Ainda não tem acesso ao Aegis, então nada muda.`)) && close();
    if (!(await askConfirm(`Tirar o acesso de ${label(w)} ao Aegis? O acesso aos aplicativos das organizações não muda.`))) return;
    act.run(
      () => unwrap(client.PUT("/admin/aegis/people/{id}", { params: { path: { id: w.userId } }, body: { admin: false, groupIds: [] } })),
      () => (notify("success", `${label(w)} não mexe mais no Aegis.`), close(), reload()),
    );
  };
  return (
    <>
      <ActionError error={act.error} />
      <SettingsGroup
        title="Pessoas"
        description="Quem pode mexer no Aegis e com qual acesso."
        action={
          <div className="flex items-center gap-2">
            {list.length > PER && (
              <SearchInput
                value={q}
                onChange={(v) => (setQ(v), page.reset())}
                label="Buscar pessoa"
                placeholder="Buscar pessoa..."
                className="w-48"
              />
            )}
            <AddPerson inside={new Set(list.map((p) => p.userId))} onPick={(p) => (setAdded(p), setOpen(p.userId))} />
          </div>
        }
      >
        {page.shown.map((p) => {
          const pp = d.people.find((x) => x.userId === p.userId);
          return (
            <SettingsRow
              key={p.userId}
              avatar={<Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={36} round />}
              title={label(p)}
              hint={pp ? levelOf(pp, d.groups) : "Ainda sem acesso"}
              tone={pp?.status === "SUSPENDED" ? "warning" : undefined}
              onToggle={() => setOpen(p.userId)}
              aside={
                !pp?.fixed && (
                  <IconButton
                    label={pp ? `Tirar o acesso de ${label(p)}` : `Cancelar ${label(p)}`}
                    disabled={act.busy}
                    onClick={() => leave(p)}
                  >
                    <XIcon />
                  </IconButton>
                )
              }
            />
          );
        })}
        {!found.length && <SettingsRow title="Ninguém com esse nome" />}
        {page.pager}
      </SettingsGroup>
      <Dialog open={!!who} onOpenChange={(o) => !o && setOpen(undefined)}>
        {who && (
          <DialogContent title={label(who)} description={who.email} className={wide}>
            <DialogBody>
              <AegisAccess
                key={who.userId}
                userId={who.userId}
                name={label(who)}
                person={person}
                groups={d.groups}
                onSaved={reload}
                account={
                  <div className="grid justify-items-start gap-4 text-sm">
                    <a href={href("users", who.userId)} className="text-link hover:underline">
                      Abrir a página da conta
                    </a>
                    {!person?.fixed && (
                      <Button variant="outline" disabled={act.busy} onClick={() => leave(who)}>
                        {person ? "Tirar o acesso ao Aegis" : "Cancelar"}
                      </Button>
                    )}
                  </div>
                }
              />
            </DialogBody>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** up to five faces and "Ana, Carla, Davi e mais 45": the size of a group at a glance */
function Faces({ people }: { people: AegisPerson[] }) {
  if (!people.length) return <span className="text-[13px] text-muted-foreground">Ninguém</span>;
  const names = people.slice(0, 3).map((p) => label(p).split(/\s+/)[0]);
  const rest = people.length - names.length;
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex">
        {people.slice(0, 5).map((p, i) => (
          <span key={p.userId} className={cn("rounded-full ring-2 ring-card", i > 0 && "-ml-1.5")}>
            <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={22} round />
          </span>
        ))}
      </span>
      <span className="max-w-56 truncate text-[13px] text-muted-foreground">
        {names.join(", ")}
        {rest > 0 && ` e mais ${rest}`}
      </span>
    </span>
  );
}

const membersOf = (g: AegisGroup, people: AegisPerson[]) => people.filter((p) => p.groupIds.includes(g.id));

function Groups({ d, reload }: { d: Data; reload: () => void }) {
  const [open, setOpen] = useState<string>();
  const g = d.groups.find((x) => x.id === open);
  return (
    <>
      <SettingsGroup
        title="Grupos de acesso"
        description="Conjuntos de permissões para dar de uma vez."
        action={
          <NewAegisGroup
            groups={d.groups}
            onSaved={(id) => (setOpen(id), reload())}
            trigger={(show) => (
              <Button size="sm" variant="default" onClick={show}>
                <PlusIcon />
                Novo grupo
              </Button>
            )}
          />
        }
      >
        {d.groups.length === 0 && (
          <SettingsRow title="Nenhum grupo" hint="Crie um para cada tipo de trabalho, como Suporte ou Aplicativos." />
        )}
        {d.groups.map((x) => (
          <SettingsRow
            key={x.id}
            icon={<UsersIcon />}
            title={x.name}
            hint={count(x.permissions.length, "permissão", "permissões")}
            action={<Faces people={membersOf(x, d.people)} />}
            onToggle={() => setOpen(x.id)}
          />
        ))}
      </SettingsGroup>
      <Dialog open={!!g} onOpenChange={(o) => !o && setOpen(undefined)}>
        {g && (
          <DialogContent icon={<UsersIcon />} title={<GroupName key={g.id} g={g} onDone={reload} />} className={wide}>
            <DialogBody>
              <GroupDetail key={g.id} g={g} people={d.people} reload={reload} onGone={() => setOpen(undefined)} />
            </DialogBody>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** the group's name in the modal's title: a click turns it into a field, Enter or leaving it saves, Esc keeps the old one */
function GroupName({ g, onDone }: { g: AegisGroup; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(g.name);
  const act = useAct();
  const save = () => {
    const name = v.trim();
    if (!name || name === g.name) return (setEditing(false), setV(g.name));
    act.run(
      () => unwrap(client.PATCH("/admin/aegis/groups/{id}", { params: { path: { id: g.id } }, body: { name } })),
      () => (setEditing(false), notify("success", `Grupo renomeado para ${name}.`), onDone()),
    );
  };
  if (!editing)
    return (
      <button
        type="button"
        title="Renomear"
        onClick={() => (setV(g.name), setEditing(true))}
        className="group/name -mx-1.5 flex max-w-full items-center gap-2 rounded-md px-1.5 text-left hover:bg-surface-2"
      >
        <span className="truncate">{g.name}</span>
        <PencilIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover/name:opacity-100" />
      </button>
    );
  return (
    <>
      <Input
        autoFocus
        aria-label="Nome do grupo"
        className="h-8 text-base font-semibold"
        maxLength={GROUP_NAME_MAX}
        value={v}
        disabled={act.busy}
        onChange={(e) => setV(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") e.preventDefault(), e.stopPropagation(), setV(g.name), setEditing(false);
        }}
      />
      <ActionError error={act.error} />
    </>
  );
}

function GroupDetail({ g, people, reload, onGone }: { g: AegisGroup; people: AegisPerson[]; reload: () => void; onGone: () => void }) {
  const [perms, setPerms] = useState(g.permissions);
  const key = g.permissions.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setPerms(g.permissions), [key]);
  const act = useAct();
  const diff = changes(perms, g.permissions);
  useLeaveGuard(diff > 0);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const inside = membersOf(g, people);
  // to add: people of Aegis outside the group; full access needs no group
  const pool = adding ? people.filter((p) => !p.admin && !p.groupIds.includes(g.id)) : inside;
  const found = pool.filter((p) => matches(p, q.trim().toLowerCase()));
  const page = usePage(found, 6);
  const path = { params: { path: { id: g.id } } };
  const toggle = (p: AegisPerson) =>
    act.run(
      () =>
        unwrap(
          client.PUT("/admin/aegis/people/{id}", {
            params: { path: { id: p.userId } },
            body: { admin: p.admin, groupIds: flip(p.groupIds, g.id) },
          }),
        ),
      () => (notify("success", adding ? `${label(p)} entrou no grupo.` : `${label(p)} saiu do grupo.`), reload()),
    );
  const remove = async () =>
    (await askConfirm(`Excluir o grupo ${g.name}? Quem está só nele deixa de mexer no Aegis.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/aegis/groups/{id}", path)),
      () => (notify("success", `Grupo ${g.name} excluído.`), onGone(), reload()),
    );
  return (
    <div className="grid gap-4">
      <ActionError error={act.error} />
      <Tabs defaultValue="perms">
        <div>
          <TabsList className="-mx-5 px-5">
            <TabsTrigger value="perms">
              Permissões <span className="ml-1 text-muted-foreground tabular-nums">{g.permissions.length}</span>
            </TabsTrigger>
            <TabsTrigger value="members">
              Membros <span className="ml-1 text-muted-foreground tabular-nums">{inside.length}</span>
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="members" className="grid gap-3">
          <div className="flex gap-2">
            <SearchInput
              value={q}
              onChange={(v) => (setQ(v), page.reset())}
              label={adding ? "Buscar quem adicionar" : "Buscar membro"}
              placeholder={adding ? "Buscar quem adicionar..." : "Buscar membro..."}
              className="flex-1"
            />
            <Button size="sm" variant={adding ? "outline" : "default"} onClick={() => (setAdding(!adding), setQ(""), page.reset())}>
              {adding ? (
                "Ver membros"
              ) : (
                <>
                  <PlusIcon />
                  Adicionar
                </>
              )}
            </Button>
          </div>
          <ul className={cn(cardClass, "overflow-hidden")}>
            {page.shown.map((p) => (
              <li key={p.userId} className="settings-row flex items-center gap-3 px-4 py-2.5 text-sm">
                <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={26} round />
                <span className="min-w-0 flex-1 truncate">
                  {label(p)} <span className="text-muted-foreground">{p.email}</span>
                </span>
                <Button size="sm" variant={adding ? "outline" : "ghost"} disabled={act.busy} onClick={() => toggle(p)}>
                  {adding ? "Adicionar" : "Tirar"}
                </Button>
              </li>
            ))}
            {!found.length && (
              <li className="settings-row px-4 py-3 text-sm text-muted-foreground">
                {q ? "Ninguém com esse nome." : adding ? "Todo mundo do Aegis já está no grupo." : "Ninguém no grupo ainda."}
              </li>
            )}
            {page.pager}
          </ul>
          {adding && <p className="text-xs text-muted-foreground">Quem ainda não mexe no Aegis entra por Pessoas.</p>}
        </TabsContent>
        <TabsContent value="perms" className="grid gap-3">
          <PendingBar
            count={diff}
            busy={act.busy || perms.length === 0}
            onDiscard={() => setPerms(g.permissions)}
            onApply={() =>
              act.run(
                () => unwrap(client.PATCH("/admin/aegis/groups/{id}", { ...path, body: { permissions: asKeys(perms) } })),
                () => (notify("success", `Grupo ${g.name} atualizado para todos que estão nele.`), reload()),
              )
            }
          />
          {perms.length === 0 && (
            <p className="text-sm text-warn">Um grupo precisa de pelo menos uma permissão. Se não serve mais, exclua.</p>
          )}
          <PermTable value={perms} onChange={setPerms} disabled={act.busy} />
        </TabsContent>
      </Tabs>
      <div className="-mx-5 -mb-4.5 flex justify-between border-t px-5 py-3">
        <Button
          variant="destructive"
          className="border border-destructive/30 hover:border-destructive/50"
          disabled={act.busy}
          onClick={remove}
        >
          Excluir o grupo
        </Button>
        <DialogClose asChild>
          <Button variant="outline">Fechar</Button>
        </DialogClose>
      </div>
    </div>
  );
}

type CompanyKeys = paths["/admin/aegis/company-roles/{role}"]["put"]["requestBody"]["content"]["application/json"]["permissions"];
type Role = "OWNER" | "ADMIN" | "MEMBER";
const ROLES: [Role, string][] = [
  ["OWNER", "Dono"],
  ["ADMIN", "Administrador"],
  ["MEMBER", "Membro"],
];
const ROLE_ICON: Record<Role, React.ReactNode> = { OWNER: <CrownIcon />, ADMIN: <ShieldCheckIcon />, MEMBER: <UserIcon /> };

/** What Dono, Administrador and Membro may do inside their own company: the same in every one. One row per role. */
function CompanyRoles() {
  const roles = useLoad(() => unwrap(client.GET("/admin/aegis/company-roles")), []);
  const [open, setOpen] = useState<Role>();
  return (
    <SettingsGroup title="Papéis nas organizações" description="O que cada papel pode dentro da própria organização.">
      {roles.error ? (
        <li className="p-4">
          <ErrorBanner error={roles.error} onRetry={roles.reload} />
        </li>
      ) : !roles.data ? (
        <li className="p-4">
          <Loading what="papéis" shape="lines" />
        </li>
      ) : (
        ROLES.map(([role, name]) => {
          const on = open === role;
          const perms = roles.data?.find((r) => r.role === role)?.permissions ?? [];
          return (
            <Fragment key={role}>
              <SettingsRow
                icon={ROLE_ICON[role]}
                title={name}
                hint={count(perms.length, "permissão", "permissões")}
                open={on}
                onToggle={() => setOpen(on ? undefined : role)}
              />
              {on && (
                <RowPanel>
                  <RoleEditor role={role} name={name} cur={perms} onSaved={roles.reload} />
                </RowPanel>
              )}
            </Fragment>
          );
        })
      )}
    </SettingsGroup>
  );
}

function RoleEditor({ role, name, cur, onSaved }: { role: Role; name: string; cur: string[]; onSaved: () => void }) {
  const [perms, setPerms] = useState(cur);
  const key = cur.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setPerms(cur), [key]);
  const act = useAct();
  const diff = changes(perms, cur);
  useLeaveGuard(diff > 0);
  return (
    <div className="grid gap-4">
      <ActionError error={act.error} />
      <PendingBar
        count={diff}
        busy={act.busy}
        onDiscard={() => setPerms(cur)}
        onApply={() =>
          act.run(
            () =>
              unwrap(
                client.PUT("/admin/aegis/company-roles/{role}", {
                  params: { path: { role } },
                  body: { permissions: perms as CompanyKeys },
                }),
              ),
            () => (notify("success", `Papel ${name} atualizado em todas as organizações.`), onSaved()),
          )
        }
      />
      <PermTable value={perms} onChange={setPerms} only={COMPANY_KEYS} disabled={act.busy} />
    </div>
  );
}
