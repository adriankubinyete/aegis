// The access groups of a company: each one opens its own applications, with the roles in each, for the people in it.
import { CheckIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { count, GROUP_NAME_MAX, ListFrame, ListRow, Pill, RowText, SmallTitle } from "@/components/access-parts";
import { AppIcon } from "@/components/app-icon";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { PendingBar } from "@/components/pending-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { flip } from "@/lib/aegis-perms";
import { userAvatar } from "@/lib/avatar";
import { useCan } from "@/lib/perms";
import { useDebounced } from "@/lib/search";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { useLeaveGuard } from "../router";
import { ActionError, Empty, ErrorBanner, FormDialog, FormErrorLine, Loading, TextField, useAct, useLoad } from "../ui";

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
      <Button variant="default" className="w-full" onClick={start}>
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

/** The "Grupos de acesso" tab of a company. */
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
  const [picked, setPicked] = useState<string>();
  if (!can("members:read")) return null;
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!groups) return <Loading what="grupos de acesso" shape="lines" />;
  const g = groups.find((x) => x.id === picked) ?? groups[0];
  if (!manages && !g) return <Empty>Esta organização ainda não tem grupos de acesso.</Empty>;
  return (
    <ListFrame
      list={
        groups.length ? (
          groups.map((x) => (
            <ListRow key={x.id} on={x.id === g?.id} onClick={() => setPicked(x.id)}>
              <RowText
                title={x.name}
                sub={`${count(x.members, "pessoa", "pessoas")}, ${count(x.apps.length, "aplicativo", "aplicativos")}`}
              />
            </ListRow>
          ))
        ) : (
          <li className="px-2.5 py-2 text-sm text-muted-foreground">Nenhum grupo ainda.</li>
        )
      }
      action={manages ? <NewGroup orgId={orgId} apps={apps} onSaved={(id) => (setPicked(id), reload())} /> : undefined}
    >
      <div className="p-5">
        {g ? (
          <Detail key={g.id} orgId={orgId} g={g} apps={apps} reload={reload} manages={manages} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Crie um grupo para cada time da organização, como Suporte, Comercial e Financeiro.
          </p>
        )}
      </div>
    </ListFrame>
  );
}

function Rename({ orgId, g, onDone }: { orgId: string; g: OrgGroup; onDone: () => void }) {
  const [name, setName] = useState(g.name);
  return (
    <FormDialog
      trigger="Renomear"
      title="Renomear o grupo"
      submit={() =>
        unwrap(client.PATCH("/admin/orgs/{id}/groups/{groupId}", { params: { path: { id: orgId, groupId: g.id } }, body: { name } }))
      }
      onDone={onDone}
    >
      <TextField label="Nome" name="name" required maxLength={GROUP_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
    </FormDialog>
  );
}

function Detail({
  orgId,
  g,
  apps,
  reload,
  manages,
}: {
  orgId: string;
  g: OrgGroup;
  apps: AppChoice[];
  reload: () => void;
  manages: boolean;
}) {
  const [value, setValue] = useState(g.apps);
  const key = keyOf(g.apps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content
  useEffect(() => setValue(g.apps), [key]);
  const [tick, setTick] = useState(0);
  const act = useAct();
  const changed = keyOf(value) !== key;
  useLeaveGuard(changed);
  const path = { params: { path: { id: orgId, groupId: g.id } } };
  const toggle = (m: { id: string; on: boolean }) => {
    const p = { params: { path: { id: orgId, groupId: g.id, memberId: m.id } } };
    act.run(
      () =>
        unwrap(
          m.on
            ? client.PUT("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p)
            : client.DELETE("/admin/orgs/{id}/groups/{groupId}/members/{memberId}", p),
        ),
      () => (setTick((t) => t + 1), reload()),
    );
  };
  const remove = async () =>
    (await askConfirm(`Excluir o grupo ${g.name}? Quem está nele perde o acesso que vinha só dele.`)) &&
    act.run(
      () => unwrap(client.DELETE("/admin/orgs/{id}/groups/{groupId}", path)),
      () => (notify("success", `Grupo ${g.name} excluído.`), reload()),
    );
  return (
    <div className="grid max-w-3xl gap-5">
      <ActionError error={act.error} />
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{g.name}</h2>
        {manages && (
          <>
            <Rename key={g.name} orgId={orgId} g={g} onDone={reload} />
            <Button variant="outline" disabled={act.busy} onClick={remove}>
              <Trash2Icon />
              Excluir
            </Button>
          </>
        )}
      </div>
      <div className="grid gap-2">
        <SmallTitle>Quem está no grupo</SmallTitle>
        <People orgId={orgId} tick={tick} on={(m) => !!m.groupIds?.includes(g.id)} onToggle={toggle} disabled={act.busy || !manages} />
      </div>
      <div className="grid gap-2">
        <SmallTitle>Aplicativos que o grupo libera</SmallTitle>
        <AppsEditor apps={apps} value={value} onChange={setValue} disabled={act.busy || !manages} />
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
      </div>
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
  const act = useAct();
  const path = { params: { path: { id: orgId } } };
  const groups = useLoad(async () => {
    if (!pick) return undefined;
    const [all, mine] = await Promise.all([
      unwrap(client.GET("/admin/orgs/{id}/groups", path)),
      unwrap(client.GET("/admin/orgs/{id}/groups", { params: { ...path.params, query: { memberId } } })),
    ]);
    return { all, mine: mine.map((g) => g.id) };
  }, [orgId, memberId, pick]);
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
  const gives = access.flatMap((a) => {
    const app = apps.find((x) => x.id === a.applicationId);
    return app ? a.groups.map((g) => ({ app, g })) : [];
  });
  return (
    <div className="mb-1 grid gap-4">
      <ActionError error={act.error} />
      <ErrorBanner error={groups.error} onRetry={groups.reload} />
      {pick && groups.data && (
        <div className="grid gap-2">
          <SmallTitle>Grupos de acesso</SmallTitle>
          {groups.data.all.length === 0 ? (
            <p className="text-sm text-muted-foreground">Esta organização ainda não tem grupos.</p>
          ) : (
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
          )}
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
