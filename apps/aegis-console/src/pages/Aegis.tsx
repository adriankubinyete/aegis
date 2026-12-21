// Who may act in Aegis itself: the people, the access groups, and what each role may do inside its own company.
import type { paths } from "@aegis/contracts";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { count, GROUP_NAME_MAX, ListFrame, ListRow, RowText, SmallTitle } from "@/components/access-parts";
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
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { PendingBar } from "@/components/pending-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { notify } from "@/components/ui/sonner";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { COMPANY_KEYS, changes, flip } from "@/lib/aegis-perms";
import { userAvatar } from "@/lib/avatar";
import { useDebounced } from "@/lib/search";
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
  const [tab, setTab] = useState("people");
  if (isForbidden(data.error)) return <NoAccess what="o acesso ao Aegis" />;
  if (data.error && !data.loading) return <PageError error={data.error} onRetry={data.reload} />;
  if (!data.data) return <Loading what="acesso ao Aegis" shape="page" />;
  const d = data.data;
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <PageBand
        header={
          <div>
            <h1 className="text-xl font-semibold">Aegis</h1>
            <p className="mt-1 text-sm text-muted-foreground">Quem pode mexer no Aegis e o que cada pessoa pode fazer nele.</p>
          </div>
        }
      >
        <TabsTrigger value="people" className={bandTab}>
          Pessoas <TabCount n={d.people.length} />
        </TabsTrigger>
        <TabsTrigger value="groups" className={bandTab}>
          Grupos de acesso <TabCount n={d.groups.length} />
        </TabsTrigger>
        <TabsTrigger value="company" className={bandTab}>
          Papéis nas organizações
        </TabsTrigger>
      </PageBand>
      <TabsContent value="people">
        <People d={d} reload={data.reload} />
      </TabsContent>
      <TabsContent value="groups">
        <Groups d={d} reload={data.reload} />
      </TabsContent>
      <TabsContent value="company">
        <CompanyRoles />
      </TabsContent>
    </Tabs>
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
      <Button variant="default" className="w-full" onClick={() => (setQ(""), setOpen(true))}>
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

function People({ d, reload }: { d: Data; reload: () => void }) {
  const [picked, setPicked] = useState<string>();
  /** chosen in "Adicionar pessoa", with no access yet: in the list until the first "Aplicar" */
  const [added, setAdded] = useState<Someone>();
  const extra = added && !d.people.some((p) => p.userId === added.userId) ? [added] : [];
  const list: Someone[] = [...extra, ...d.people];
  const who = list.find((p) => p.userId === picked) ?? list[0];
  const person = d.people.find((p) => p.userId === who?.userId);
  const act = useAct();
  const leave = async () => {
    if (!who || !person) return setAdded(undefined);
    if (!(await askConfirm(`Tirar o acesso de ${label(who)} ao Aegis? O acesso aos aplicativos das organizações não muda.`))) return;
    act.run(
      () => unwrap(client.PUT("/admin/aegis/people/{id}", { params: { path: { id: who.userId } }, body: { admin: false, groupIds: [] } })),
      () => (notify("success", `${label(who)} não mexe mais no Aegis.`), setAdded(undefined), reload()),
    );
  };
  return (
    <ListFrame
      list={list.map((p) => {
        const inside = d.people.find((x) => x.userId === p.userId);
        return (
          <ListRow key={p.userId} on={p.userId === who?.userId} onClick={() => setPicked(p.userId)}>
            <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={label(p)} seed={p.userId} size={28} round />
            <RowText title={label(p)} sub={inside ? levelOf(inside, d.groups) : "Ainda sem acesso"} />
            {inside?.status === "SUSPENDED" && <Badge tone="warning">Suspenso</Badge>}
          </ListRow>
        );
      })}
      action={<AddPerson inside={new Set(list.map((p) => p.userId))} onPick={(p) => (setAdded(p), setPicked(p.userId))} />}
    >
      {who && (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-4">
            <Avatar url={userAvatar(who.userId, who.avatarUpdatedAt)} name={label(who)} seed={who.userId} size={40} round />
            <div className="min-w-0 flex-1">
              <a href={href("users", who.userId)} className="block truncate font-semibold hover:underline">
                {label(who)}
              </a>
              <div className="truncate text-sm text-muted-foreground">{who.email}</div>
            </div>
            {!person?.fixed && (
              <Button size="sm" variant="outline" disabled={act.busy} onClick={leave}>
                {person ? "Tirar o acesso" : "Cancelar"}
              </Button>
            )}
          </div>
          <div className="p-5">
            <ActionError error={act.error} />
            <AegisAccess key={who.userId} userId={who.userId} name={label(who)} person={person} groups={d.groups} onSaved={reload} />
          </div>
        </>
      )}
    </ListFrame>
  );
}

function Groups({ d, reload }: { d: Data; reload: () => void }) {
  const [picked, setPicked] = useState<string>();
  const g = d.groups.find((x) => x.id === picked) ?? d.groups[0];
  return (
    <ListFrame
      list={
        d.groups.length ? (
          d.groups.map((x) => (
            <ListRow key={x.id} on={x.id === g?.id} onClick={() => setPicked(x.id)}>
              <RowText
                title={x.name}
                sub={`${count(x.permissions.length, "permissão", "permissões")}, ${count(x.members, "pessoa", "pessoas")}`}
              />
            </ListRow>
          ))
        ) : (
          <li className="px-2.5 py-2 text-sm text-muted-foreground">Nenhum grupo ainda.</li>
        )
      }
      action={
        <NewAegisGroup
          groups={d.groups}
          onSaved={(id) => (setPicked(id), reload())}
          trigger={(open) => (
            <Button variant="default" className="w-full" onClick={open}>
              <PlusIcon />
              Novo grupo
            </Button>
          )}
        />
      }
    >
      <div className="p-5">
        {g ? (
          <GroupDetail key={g.id} g={g} people={d.people} reload={reload} />
        ) : (
          <p className="text-sm text-muted-foreground">Crie um grupo para cada tipo de trabalho, como Suporte ou Aplicativos.</p>
        )}
      </div>
    </ListFrame>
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
/** What Dono, Administrador and Membro may do inside their own company: the same in every one. */
function CompanyRoles() {
  const roles = useLoad(() => unwrap(client.GET("/admin/aegis/company-roles")), []);
  const [role, setRole] = useState<Role>("ADMIN");
  const cur = roles.data?.find((r) => r.role === role)?.permissions ?? [];
  const [perms, setPerms] = useState(cur);
  const key = `${role}.${cur.join()}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setPerms(cur), [key]);
  const act = useAct();
  const diff = changes(perms, cur);
  useLeaveGuard(diff > 0);
  const name = ROLES.find(([r]) => r === role)?.[1];
  if (roles.error) return <ErrorBanner error={roles.error} onRetry={roles.reload} />;
  if (!roles.data) return <Loading what="papéis" shape="lines" />;
  return (
    <div className="grid gap-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        O que cada papel pode dentro da própria organização. Vale para todas as organizações e não dá nada fora delas.
      </p>
      <div className="flex gap-1.5">
        {ROLES.map(([r, text]) => (
          <Button
            key={r}
            size="sm"
            variant={r === role ? "default" : "outline"}
            aria-pressed={r === role}
            disabled={act.busy || (diff > 0 && r !== role)}
            onClick={() => setRole(r)}
          >
            {text}
          </Button>
        ))}
      </div>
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
            () => (notify("success", `Papel ${name} atualizado em todas as organizações.`), roles.reload()),
          )
        }
      />
      <PermEditor value={perms} onChange={setPerms} only={COMPANY_KEYS} disabled={act.busy} />
    </div>
  );
}
