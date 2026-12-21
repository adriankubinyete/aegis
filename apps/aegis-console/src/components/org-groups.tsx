// The access groups of a company: each one opens its own applications, with the roles in each, for the people in it.
import { CheckIcon, PlusIcon, UsersIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { count, GROUP_NAME_MAX, Pill, SmallTitle } from "@/components/access-parts";
import { AppIcon } from "@/components/app-icon";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { Faces, GroupName, WIDE_MODAL } from "@/components/group-parts";
import { usePage } from "@/components/list-pager";
import { PendingBar } from "@/components/pending-bar";
import { SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { flip } from "@/lib/aegis-perms";
import { userAvatar } from "@/lib/avatar";
import { useCan } from "@/lib/perms";
import { useDebounced } from "@/lib/search";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { useLeaveGuard } from "../router";
import { ActionError, Empty, ErrorBanner, FormErrorLine, Loading, useAct, useLoad } from "../ui";

export type OrgGroup = Res<"/admin/orgs/{id}/groups", "get">[number];
type Apps = OrgGroup["apps"];
type Role = { id: string; name: string; delegable: boolean };
/** the company's applications, with the roles of each */
export type AppChoice = { id: string; name: string; iconUrl: string | null; roles: Role[] };

const keyOf = (a: Apps) =>
  a
    .map((x) => `${x.applicationId}:${[...x.roleIds].sort().join()}`)
    .sort()
    .join(";");
const roleNames = (app: AppChoice | undefined, ids: string[]) =>
  ids
    .map((id) => app?.roles.find((r) => r.id === id)?.name)
    .filter(Boolean)
    .join(", ") || "sem papel";

/** On = the group opens the application, with the roles picked. */
function AppsEditor({
  apps,
  value,
  onChange,
  disabled,
}: {
  apps: AppChoice[];
  value: Apps;
  onChange: (a: Apps) => void;
  disabled: boolean;
}) {
  const can = useCan();
  if (!apps.length) return <p className="text-sm text-muted-foreground">Esta organização não tem aplicativos liberados.</p>;
  return (
    <div className="grid gap-2">
      {apps.map((a) => {
        const mine = value.find((x) => x.applicationId === a.id);
        const rest = value.filter((x) => x !== mine);
        return (
          <div key={a.id} className={cn("rounded-lg border p-3", mine && "bg-surface-2/50")}>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is the control */}
            <label className="flex cursor-pointer items-center gap-2.5">
              <AppIcon id={a.id} url={a.iconUrl} name={a.name} size={24} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.name}</span>
              <Switch
                checked={!!mine}
                disabled={disabled}
                aria-label={`Liberar ${a.name}`}
                onCheckedChange={(on) => onChange(on ? [...value, { applicationId: a.id, roleIds: [] }] : rest)}
              />
            </label>
            {mine && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {a.roles.map((r) => {
                  const may = r.delegable || can("access:assign_all");
                  return (
                    <Pill
                      key={r.id}
                      on={mine.roleIds.includes(r.id)}
                      disabled={disabled || !may}
                      title={may ? undefined : "Só o dono da organização dá este papel."}
                      onClick={() => onChange([...rest, { applicationId: a.id, roleIds: flip(mine.roleIds, r.id) }])}
                    >
                      {r.name}
                    </Pill>
                  );
                })}
                {a.roles.length === 0 && (
                  <span className="text-xs text-muted-foreground">
                    {/* the names of the roles are only for who gives access */}
                    {mine.roleIds.length ? count(mine.roleIds.length, "papel", "papéis") : "Este aplicativo não tem papéis."}
                  </span>
                )}
                {a.roles.length > 0 && mine.roleIds.length === 0 && (
                  <span className="self-center text-xs text-muted-foreground">
                    Sem papel: a pessoa entra, mas o aplicativo decide o que ela vê.
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The people of the company, searched by the API, as checkboxes. */
function People({
  orgId,
  on,
  onToggle,
  disabled,
  tick = 0,
}: {
  orgId: string;
  on: (m: { id: string; groupIds?: string[] }) => boolean;
  onToggle: (m: { id: string; on: boolean }) => void;
  disabled: boolean;
  /** changes when the list must be read again */
  tick?: number;
}) {
  const can = useCan();
  const [q, setQ] = useState("");
  const search = useDebounced(q.trim());
  const members = useLoad(
    () =>
      unwrap(client.GET("/admin/orgs/{id}/members", { params: { path: { id: orgId }, query: { limit: 100, q: search || undefined } } })),
    [orgId, search, tick],
  );
  const list = members.data?.items ?? [];
  const more = (members.data?.total ?? 0) - list.length;
  return (
    <div className="grid gap-2">
      <ErrorBanner error={members.error} onRetry={members.reload} />
      {(q || (members.data?.total ?? 0) > 12) && (
        <SearchInput
          value={q}
          onChange={setQ}
          label="Buscar membros"
          placeholder="Buscar por nome ou e-mail..."
          className="w-full max-w-sm"
        />
      )}
      {!members.data && members.loading ? (
        <Loading what="membros" shape="lines" />
      ) : (
        <div className="flex max-h-56 flex-wrap gap-x-5 gap-y-2 overflow-y-auto">
          {list.map((m) => {
            const name = m.name || m.email;
            const locked = m.orgRole === "OWNER" && !can("access:assign_all");
            return (
              // biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is the control
              <label
                key={m.id}
                className="flex cursor-pointer items-center gap-2 text-sm"
                title={locked ? "Só um dono muda o acesso de um dono." : m.email}
              >
                <Checkbox
                  checked={on(m)}
                  disabled={disabled || locked}
                  aria-label={name}
                  onCheckedChange={(v) => onToggle({ id: m.id, on: v === true })}
                />
                <Avatar url={userAvatar(m.userId, m.avatarUpdatedAt)} name={name} seed={m.userId} size={20} round />
                {name}
              </label>
            );
          })}
          {list.length === 0 && <p className="text-sm text-muted-foreground">{q ? `Ninguém para “${q}”.` : "Nenhum membro."}</p>}
        </div>
      )}
      {more > 0 && <p className="text-xs text-muted-foreground">Mais {count(more, "pessoa", "pessoas")}: use a busca.</p>}
    </div>
  );
}

function NewGroup({ orgId, apps, onSaved }: { orgId: string; apps: AppChoice[]; onSaved: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [value, setValue] = useState<Apps>([]);
  const [who, setWho] = useState<string[]>([]);
  const act = useAct();
  const start = () => {
    setName("");
    setValue([]);
    setWho([]);
    setOpen(true);
  };
  const save = () =>
    act.run(async () => {
      const g = await unwrap(
        client.POST("/admin/orgs/{id}/groups", {
          params: { path: { id: orgId } },
          body: { name: name.trim(), apps: value, memberIds: who },
        }),
      );
      setOpen(false);
      notify("success", `Grupo ${g.name} criado.`);
      onSaved(g.id);
    });
  return (
    <>
      <Button variant="default" onClick={start}>
        <PlusIcon />
        Novo grupo
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Novo grupo de acesso"
          description="Quem está no grupo entra nos aplicativos que ele libera."
          className="w-[min(36rem,calc(100vw-2rem))] max-w-none sm:max-w-none"
        >
          <DialogBody>
            <div className="grid gap-5">
              {/* biome-ignore lint/a11y/noLabelWithoutControl: the Input inside is the control */}
              <label className="grid gap-1.5 text-sm font-medium">
                Nome
                <Input
                  value={name}
                  maxLength={GROUP_NAME_MAX}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Suporte, Comercial, Financeiro"
                />
              </label>
              <div className="grid gap-2">
                <SmallTitle>Aplicativos que o grupo libera</SmallTitle>
                <AppsEditor apps={apps} value={value} onChange={setValue} disabled={act.busy} />
              </div>
              <div className="grid gap-2">
                <SmallTitle>Quem está no grupo</SmallTitle>
                <People orgId={orgId} on={(m) => who.includes(m.id)} onToggle={(m) => setWho(flip(who, m.id))} disabled={act.busy} />
              </div>
            </div>
            <FormErrorLine error={act.error} />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button variant="default" onClick={save} disabled={act.busy || !name.trim()}>
              Criar grupo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The "Grupos de acesso" tab of a company: one row per group with its first faces; a click opens it in a modal. */
export function OrgGroups({
  orgId,
  groups,
  error,
  apps,
  reload,
}: {
  orgId: string;
  groups: OrgGroup[] | undefined;
  error: unknown;
  apps: AppChoice[];
  reload: () => void;
}) {
  const can = useCan();
  const manages = can("access:assign");
  const [open, setOpen] = useState<string>();
  const [q, setQ] = useState("");
  // ponytail: the faces come from the first 100 members; "e mais N" still counts everyone
  const people = useLoad(
    () => unwrap(client.GET("/admin/orgs/{id}/members", { params: { path: { id: orgId }, query: { limit: 100 } } })),
    [orgId, groups],
  );
  if (!can("members:read")) return null;
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!groups) return <Loading what="grupos de acesso" shape="lines" />;
  if (!manages && !groups.length) return <Empty>Esta organização ainda não tem grupos de acesso.</Empty>;
  const g = groups.find((x) => x.id === open);
  const found = groups.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar" label="Buscar grupos" className="w-64 max-sm:flex-1" />
        <span className="flex-1" />
        {manages && <NewGroup orgId={orgId} apps={apps} onSaved={(id) => (setOpen(id), reload())} />}
      </div>
      <ul className={cn(cardClass, "overflow-hidden")}>
        {groups.length === 0 && (
          <SettingsRow title="Nenhum grupo" hint="Crie um para cada time da organização, como Suporte, Comercial e Financeiro." />
        )}
        {groups.length > 0 && !found.length && <SettingsRow title={`Nenhum resultado para “${q}”.`} />}
        {found.map((x) => (
          <SettingsRow
            key={x.id}
            icon={<UsersIcon />}
            title={x.name}
            hint={count(x.apps.length, "aplicativo", "aplicativos")}
            action={<Faces people={(people.data?.items ?? []).filter((m) => m.groupIds?.includes(x.id))} total={x.members} />}
            onToggle={() => setOpen(x.id)}
          />
        ))}
      </ul>
      <Dialog open={!!g} onOpenChange={(o) => !o && setOpen(undefined)}>
        {g && (
          <DialogContent
            icon={<UsersIcon />}
            title={
              manages ? (
                <GroupName
                  key={g.id}
                  name={g.name}
                  save={(name) =>
                    unwrap(
                      client.PATCH("/admin/orgs/{id}/groups/{groupId}", { params: { path: { id: orgId, groupId: g.id } }, body: { name } }),
                    )
                  }
                  onDone={reload}
                />
              ) : (
                g.name
              )
            }
            className={WIDE_MODAL}
          >
            <DialogBody>
              <Detail key={g.id} orgId={orgId} g={g} apps={apps} reload={reload} manages={manages} onGone={() => setOpen(undefined)} />
            </DialogBody>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function Detail({
  orgId,
  g,
  apps,
  reload,
  manages,
  onGone,
}: {
  orgId: string;
  g: OrgGroup;
  apps: AppChoice[];
  reload: () => void;
  manages: boolean;
  onGone: () => void;
}) {
  const [value, setValue] = useState(g.apps);
  const key = keyOf(g.apps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setValue(g.apps), [key]);
  const act = useAct();
  const changed = keyOf(value) !== key;
  useLeaveGuard(changed);
  const path = { params: { path: { id: orgId, groupId: g.id } } };
  const remove = async () =>
    (await askConfirm(`Excluir o grupo ${g.name}? Quem está nele perde o acesso que vinha só dele.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/orgs/{id}/groups/{groupId}", path)),
      () => (notify("success", `Grupo ${g.name} excluído.`), onGone(), reload()),
    );
  return (
    <div className="grid gap-4">
      <ActionError error={act.error} />
      <Tabs defaultValue="apps">
        <TabsList className="-mx-5 px-5">
          <TabsTrigger value="apps">
            Aplicativos <span className="ml-1 text-muted-foreground tabular-nums">{g.apps.length}</span>
          </TabsTrigger>
          <TabsTrigger value="members">
            Membros <span className="ml-1 text-muted-foreground tabular-nums">{g.members}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="apps" className="grid gap-3">
          <PendingBar
            count={changed ? 1 : 0}
            busy={act.busy}
            onDiscard={() => setValue(g.apps)}
            onApply={() =>
              act.run(
                () => unwrap(client.PATCH("/admin/orgs/{id}/groups/{groupId}", { ...path, body: { apps: value } })),
                () => (notify("success", `Grupo ${g.name} atualizado para todos que estão nele.`), reload()),
              )
            }
          />
          <AppsEditor apps={apps} value={value} onChange={setValue} disabled={act.busy || !manages} />
        </TabsContent>
        <TabsContent value="members">
          <GroupMembers orgId={orgId} g={g} manages={manages} onChange={reload} />
        </TabsContent>
      </Tabs>
      <div className="-mx-5 -mb-4.5 flex justify-between border-t px-5 py-3">
        {manages ? (
          <Button
            variant="destructive"
            className="border border-destructive/30 hover:border-destructive/50"
            disabled={act.busy}
            onClick={remove}
          >
            Excluir o grupo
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

type Someone = Res<"/admin/orgs/{id}/members", "get">["items"][number];

/** a person in the group's list, with the one button of the moment */
function MemberLine({ m, action, busy, onClick }: { m: Someone; action: string | false; busy: boolean; onClick: () => void }) {
  const can = useCan();
  const name = m.name || m.email;
  const locked = m.orgRole === "OWNER" && !can("access:assign_all");
  return (
    <li className="settings-row flex items-center gap-3 px-4 py-2.5 text-sm">
      <Avatar url={userAvatar(m.userId, m.avatarUpdatedAt)} name={name} seed={m.userId} size={26} round />
      <span className="min-w-0 flex-1 truncate">
        {name} {m.name && <span className="text-muted-foreground">{m.email}</span>}
      </span>
      {action && (
        <Button
          size="sm"
          variant={action === "Adicionar" ? "outline" : "ghost"}
          disabled={busy || locked}
          title={locked ? "Só um dono muda o acesso de um dono." : undefined}
          onClick={onClick}
        >
          {action}
        </Button>
      )}
    </li>
  );
}

/** Who is in the group, searched by the API, six at a time; "Adicionar" turns the list into the members outside it. */
function GroupMembers({ orgId, g, manages, onChange }: { orgId: string; g: OrgGroup; manages: boolean; onChange: () => void }) {
  const [q, setQ] = useState("");
  const search = useDebounced(q.trim());
  const [adding, setAdding] = useState(false);
  const act = useAct();
  const list = useLoad(
    () =>
      unwrap(
        client.GET("/admin/orgs/{id}/members", {
          params: { path: { id: orgId }, query: { limit: 100, q: search || undefined, groupId: adding ? undefined : g.id } },
        }),
      ),
    [orgId, search, adding, g.members],
  );
  const items = list.data?.items ?? [];
  const pool = adding ? items.filter((m) => !m.groupIds?.includes(g.id)) : items;
  const page = usePage(pool, 6);
  const more = (list.data?.total ?? 0) - items.length;
  const look = adding ? "Buscar quem adicionar" : "Buscar membro";
  const none = q ? "Ninguém com esse nome." : adding ? "Todo mundo da organização já está no grupo." : "Ninguém no grupo ainda.";
  const toggle = (m: Someone) => {
    const p = { params: { path: { id: orgId, groupId: g.id, memberId: m.id } } };
    const name = m.name || m.email;
    act.run(
      () =>
        unwrap(
          adding
            ? client.PUT("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p)
            : client.DELETE("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p),
        ),
      () => (notify("success", adding ? `${name} entrou no grupo.` : `${name} saiu do grupo.`), list.reload(), onChange()),
    );
  };
  return (
    <div className="grid gap-3">
      <ActionError error={act.error} />
      <ErrorBanner error={list.error} onRetry={list.reload} />
      <div className="flex gap-2">
        <SearchInput value={q} onChange={(v) => (setQ(v), page.reset())} label={look} placeholder={`${look}...`} className="flex-1" />
        {manages && (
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
        )}
      </div>
      {!list.data && list.loading ? (
        <Loading what="membros" shape="lines" />
      ) : (
        <ul className={cn(cardClass, "overflow-hidden")}>
          {page.shown.map((m) => (
            <MemberLine key={m.id} m={m} action={manages && (adding ? "Adicionar" : "Tirar")} busy={act.busy} onClick={() => toggle(m)} />
          ))}
          {!pool.length && <li className="settings-row px-4 py-3 text-sm text-muted-foreground">{none}</li>}
          {page.pager}
        </ul>
      )}
      {more > 0 && <p className="text-xs text-muted-foreground">Mais {count(more, "pessoa", "pessoas")}: use a busca.</p>}
    </div>
  );
}

/** In the invitation: the groups the person is in from the first sign-in, and what they open. */
export function InviteGroups({
  groups,
  apps,
  value,
  onChange,
}: {
  groups: OrgGroup[];
  apps: AppChoice[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  if (groups.length === 0) return null;
  const lines = groups
    .filter((g) => value.includes(g.id))
    .flatMap((g) =>
      g.apps.map((x) => {
        const app = apps.find((a) => a.id === x.applicationId);
        return `${app?.name ?? "aplicativo"}: ${roleNames(app, x.roleIds)}`;
      }),
    );
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">Grupos de acesso (opcional)</span>
      <div className="flex flex-wrap gap-1.5">
        {groups.map((g) => (
          <Pill key={g.id} on={value.includes(g.id)} onClick={() => onChange(flip(value, g.id))}>
            {g.name}
          </Pill>
        ))}
      </div>
      {lines.length > 0 && <p className="text-[13px] text-muted-foreground">Já entra com {[...new Set(lines)].join("; ")}.</p>}
    </div>
  );
}

type Access = Res<"/admin/orgs/{id}/members/{memberId}/apps", "get">;
/** The groups of the company as pills: on = the person is in it; a click puts them in or takes them out. */
export function GroupPills({ orgId, memberId, onChange }: { orgId: string; memberId: string; onChange: () => void }) {
  const act = useAct();
  const path = { params: { path: { id: orgId } } };
  const groups = useLoad(async () => {
    const [all, mine] = await Promise.all([
      unwrap(client.GET("/admin/orgs/{id}/groups", path)),
      unwrap(client.GET("/admin/orgs/{id}/groups", { params: { ...path.params, query: { memberId } } })),
    ]);
    return { all, mine: mine.map((g) => g.id) };
  }, [orgId, memberId]);
  const toggle = (g: OrgGroup, on: boolean) => {
    const p = { params: { path: { id: orgId, groupId: g.id, memberId } } };
    act.run(
      () =>
        unwrap(
          on
            ? client.PUT("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p)
            : client.DELETE("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p),
        ),
      () => (groups.reload(), onChange()),
    );
  };
  if (groups.error) return <ErrorBanner error={groups.error} onRetry={groups.reload} />;
  if (!groups.data) return <Loading what="grupos" shape="lines" />;
  if (groups.data.all.length === 0) return <p className="text-sm text-muted-foreground">Esta organização ainda não tem grupos.</p>;
  return (
    <div className="grid gap-2">
      <ActionError error={act.error} />
      <div className="flex flex-wrap gap-1.5">
        {groups.data.all.map((g) => {
          const on = !!groups.data?.mine.includes(g.id);
          return (
            <Pill key={g.id} on={on} disabled={act.busy} onClick={() => toggle(g, !on)}>
              {g.name}
            </Pill>
          );
        })}
      </div>
    </div>
  );
}

/** In a person's access: their groups in this company and what each one gives. What is only theirs stays below. */
export function MemberGroups({
  orgId,
  memberId,
  access,
  apps,
  pick,
  onChange,
}: {
  orgId: string;
  memberId: string;
  access: Access;
  /** the applications on screen */
  apps: AppChoice[];
  /** false: only what the groups give, without choosing them (one application on screen) */
  pick: boolean;
  onChange: () => void;
}) {
  const gives = access.flatMap((a) => {
    const app = apps.find((x) => x.id === a.applicationId);
    return app ? a.groups.map((g) => ({ app, g })) : [];
  });
  return (
    <div className="mb-1 grid gap-4">
      {pick && (
        <div className="grid gap-2">
          <SmallTitle>Grupos de acesso</SmallTitle>
          <GroupPills orgId={orgId} memberId={memberId} onChange={onChange} />
        </div>
      )}
      {gives.length > 0 && (
        <ul className="grid gap-1.5 rounded-lg border bg-surface-2/50 p-3 text-[13px]">
          {gives.map(({ app, g }) => (
            <li key={g.id + app.id} className="flex flex-wrap items-center gap-x-2">
              <CheckIcon className="size-3.5 text-ok" />
              <b className="font-semibold">{app.name}</b>
              <span>{roleNames(app, g.roleIds)}</span>
              <span className="text-muted-foreground">pelo grupo {g.name}</span>
            </li>
          ))}
        </ul>
      )}
      <SmallTitle>Acesso extra, só desta pessoa</SmallTitle>
    </div>
  );
}
