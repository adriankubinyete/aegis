// Who may act in Aegis itself: the people, the access groups, and what each role may do inside its own company.
import type { paths } from "@aegis/contracts";
import { CrownIcon, PlusIcon, ShieldCheckIcon, Trash2Icon, UserIcon, UsersIcon } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { count, GROUP_NAME_MAX, RowText, SmallTitle } from "@/components/access-parts";
import {
  AegisAccess,
  type AegisGroup,
  type AegisPerson,
  asKeys,
  levelOf,
  NewAegisGroup,
  PermEditor,
  useAegis,
} from "@/components/aegis-access";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { PendingBar } from "@/components/pending-bar";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { SystemEmail, SystemFeedback, SystemLinks, type SystemSettings } from "@/components/system-settings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { notify } from "@/components/ui/sonner";
import { COMPANY_KEYS, changes, flip } from "@/lib/aegis-perms";
import { userAvatar } from "@/lib/avatar";
import { useDebounced } from "@/lib/search";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useLeaveGuard } from "../router";
import {
  ActionError,
  ErrorBanner,
  FormDialog,
  FormErrorLine,
  isForbidden,
  Loading,
  NoAccess,
  PageError,
  TextField,
  useAct,
  useLoad,
} from "../ui";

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
const RowPanel = ({ children }: { children: React.ReactNode }) => <li className="settings-row px-4 pt-2 pb-5 sm:pl-16">{children}</li>;

function People({ d, reload }: { d: Data; reload: () => void }) {
  const [open, setOpen] = useState<string>();
  /** chosen in "Adicionar pessoa", with no access yet: in the list until the first "Aplicar" */
  const [added, setAdded] = useState<Someone>();
  const extra = added && !d.people.some((p) => p.userId === added.userId) ? [added] : [];
  const list: Someone[] = [...extra, ...d.people];
  const act = useAct();
  const leave = async (who: Someone) => {
    if (!d.people.some((p) => p.userId === who.userId)) return setAdded(undefined);
    if (!(await askConfirm(`Tirar o acesso de ${label(who)} ao Aegis? O acesso aos aplicativos das organizações não muda.`))) return;
    act.run(
      () => unwrap(client.PUT("/admin/aegis/people/{id}", { params: { path: { id: who.userId } }, body: { admin: false, groupIds: [] } })),
      () => (notify("success", `${label(who)} não mexe mais no Aegis.`), setAdded(undefined), setOpen(undefined), reload()),
    );
  };
  return (
    <>
      <ActionError error={act.error} />
      <SettingsGroup
        title="Pessoas"
        description="Quem pode mexer no Aegis e com qual acesso."
        action={<AddPerson inside={new Set(list.map((p) => p.userId))} onPick={(p) => (setAdded(p), setOpen(p.userId))} />}
      >
        {list.map((p) => {
          const person = d.people.find((x) => x.userId === p.userId);
          const on = open === p.userId;
          return (
            <Fragment key={p.userId}>
              <SettingsRow
                avatar={<Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={36} round />}
                title={label(p)}
                hint={person ? levelOf(person, d.groups) : "Ainda sem acesso"}
                tone={person?.status === "SUSPENDED" ? "warning" : undefined}
                open={on}
                onToggle={() => setOpen(on ? undefined : p.userId)}
              />
              {on && (
                <RowPanel>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <a href={href("users", p.userId)} className="truncate hover:text-foreground hover:underline">
                      {p.email}
                    </a>
                    {!person?.fixed && (
                      <Button size="sm" variant="outline" disabled={act.busy} onClick={() => leave(p)}>
                        {person ? "Tirar o acesso" : "Cancelar"}
                      </Button>
                    )}
                  </div>
                  <AegisAccess key={p.userId} userId={p.userId} name={label(p)} person={person} groups={d.groups} onSaved={reload} />
                </RowPanel>
              )}
            </Fragment>
          );
        })}
      </SettingsGroup>
    </>
  );
}

function Groups({ d, reload }: { d: Data; reload: () => void }) {
  const [open, setOpen] = useState<string>();
  return (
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
      {d.groups.map((g) => {
        const on = open === g.id;
        return (
          <Fragment key={g.id}>
            <SettingsRow
              icon={<UsersIcon />}
              title={g.name}
              hint={`${count(g.permissions.length, "permissão", "permissões")}, ${count(g.members, "pessoa", "pessoas")}`}
              open={on}
              onToggle={() => setOpen(on ? undefined : g.id)}
            />
            {on && (
              <RowPanel>
                <GroupDetail key={g.id} g={g} people={d.people} reload={reload} />
              </RowPanel>
            )}
          </Fragment>
        );
      })}
    </SettingsGroup>
  );
}

/** a new name for a group, saved on its own */
export function RenameGroup({ name, save, onDone }: { name: string; save: (name: string) => Promise<unknown>; onDone: () => void }) {
  const [v, setV] = useState(name);
  return (
    <FormDialog trigger="Renomear" title="Renomear o grupo" submit={() => save(v)} onDone={onDone}>
      <TextField label="Nome" name="name" required maxLength={GROUP_NAME_MAX} value={v} onChange={(e) => setV(e.target.value)} />
    </FormDialog>
  );
}

function GroupDetail({ g, people, reload }: { g: AegisGroup; people: AegisPerson[]; reload: () => void }) {
  const [perms, setPerms] = useState(g.permissions);
  const key = g.permissions.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setPerms(g.permissions), [key]);
  const act = useAct();
  const diff = changes(perms, g.permissions);
  useLeaveGuard(diff > 0);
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
      reload,
    );
  const remove = async () =>
    (await askConfirm(`Excluir o grupo ${g.name}? Quem está só nele deixa de mexer no Aegis.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/aegis/groups/{id}", path)),
      () => (notify("success", `Grupo ${g.name} excluído.`), reload()),
    );
  return (
    <div className="grid gap-5">
      <ActionError error={act.error} />
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{g.name}</h2>
        <RenameGroup
          key={g.name}
          name={g.name}
          save={(name) => unwrap(client.PATCH("/admin/aegis/groups/{id}", { ...path, body: { name } }))}
          onDone={reload}
        />
        <Button variant="outline" disabled={act.busy} onClick={remove}>
          <Trash2Icon />
          Excluir
        </Button>
      </div>
      <div className="grid gap-2">
        <SmallTitle>Quem está no grupo</SmallTitle>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {people
            .filter((p) => !p.admin || p.groupIds.includes(g.id))
            .map((p) => (
              // biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is the control
              <label key={p.userId} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={p.groupIds.includes(g.id)} disabled={act.busy} aria-label={label(p)} onCheckedChange={() => toggle(p)} />
                <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={20} round />
                {label(p)}
              </label>
            ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Quem ainda não mexe no Aegis entra pela aba Pessoas. Quem é Administrador total já pode tudo e não precisa de grupo.
        </p>
      </div>
      <div className="grid gap-2">
        <SmallTitle>O que o grupo permite</SmallTitle>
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
        <PermEditor value={perms} onChange={setPerms} disabled={act.busy} />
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
      <PermEditor value={perms} onChange={setPerms} only={COMPANY_KEYS} disabled={act.busy} />
    </div>
  );
}
