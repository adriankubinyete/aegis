import type { paths } from "@aegis/contracts";
import {
  ChevronRightIcon,
  DownloadIcon,
  ListChecksIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  SearchXIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import type * as React from "react";
import { type FormEvent, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AppIcon, AppIconEditor } from "@/components/app-icon";
import { type AppKind, KindField, kindLabel } from "@/components/app-kind";
import { AppProvisioning } from "@/components/app-provisioning";
import { AppWebhook } from "@/components/app-webhook";
import { KvRow } from "@/components/cards";
import { ChipInput } from "@/components/chip-input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { askConfirm } from "@/components/confirm-host";
import { CopyField } from "@/components/copy-button";
import { DangerRow, DangerZone } from "@/components/danger-zone";
import { activeCount, type FilterField, FilterMenu } from "@/components/filter-menu";
import { GroupName } from "@/components/group-parts";
import { showLink } from "@/components/link-host";
import { bandTab, PageBand, TabCount } from "@/components/page-tabs";
import { PendingBar } from "@/components/pending-bar";
import { RowActions } from "@/components/row-actions";
import { SelectAllBox, SelectBox, SelectionBar } from "@/components/selection-bar";
import { SettingsGroup } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorPicker } from "@/components/ui/color-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { IfResults, SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { HelpTip } from "@/components/ui/tooltip";
import { ACCESS_FILE_MAX_BYTES, exportAccess, parseAccess, planImport } from "@/lib/access-file";
import { isRedirectUri, redirectUriProblem } from "@/lib/chips";
import { changedRoles, groupState, resourceTree, setMany } from "@/lib/matrix";
import { usePermissions } from "@/lib/perms";
import { matches } from "@/lib/search";
import { useSelection } from "@/lib/selection";
import { useUrlFilters, useUrlState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { authUrl } from "../config";
import { href } from "../layout/nav";
import { navigate, useLeaveGuard } from "../router";
import {
  ActionError,
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  FormErrorLine,
  FormErrors,
  isForbidden,
  ListState,
  LoadFailed,
  Loading,
  NoAccess,
  SwitchRow,
  TextField,
  URI_LIST_ITEMS,
  URI_MAX,
  useAct,
  useLoad,
} from "../ui";
import { AuditEvents } from "./Audit";

type App = Res<"/admin/apps/{id}", "get">;

/** a starting color when the brand is switched on */
const BRAND_START = "#2563eb";
/** the sign-in page as a person coming from this app sees it */
const previewUrl = (a: App) => authUrl(`/login?return_to=${encodeURIComponent(`/authorize?client_id=${a.clientId}`)}`);

/** A value that opens its own small form: a click on it (a pencil on hover); plain text without `manage`. */
function EditValue({
  manage,
  label,
  value,
  onOpen,
  submit,
  ready,
  onDone,
  children,
}: {
  manage: boolean;
  label: string;
  value: React.ReactNode;
  onOpen: () => void;
  submit: () => Promise<unknown>;
  /** false while the value cannot be sent (a list the API needs one item in) */
  ready?: boolean;
  onDone: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!manage) return <>{value}</>;
  return (
    <>
      <button
        type="button"
        aria-label={`Editar ${label}`}
        onClick={() => (onOpen(), setOpen(true))}
        className="group/edit -mx-1.5 -my-0.5 flex max-w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-0.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="min-w-0">{value}</span>
        <PencilIcon
          aria-hidden
          className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100"
        />
      </button>
      <FormDialog open={open} onOpenChange={setOpen} icon={<PencilIcon />} title={label} submit={submit} onDone={onDone} ready={ready}>
        {children}
      </FormDialog>
    </>
  );
}

const uriField = (label: string, help: string, value: string[], set: (v: string[]) => void, placeholder: string) => (
  <Field label={label} name={label} help={help}>
    {(id, s) => (
      <ChipInput
        id={id}
        maxLength={URI_MAX}
        value={value}
        onChange={(v) => {
          s.onEdit();
          set(v);
        }}
        max={URI_LIST_ITEMS}
        validate={isRedirectUri}
        problem={redirectUriProblem}
        invalid={s.invalid}
        describedBy={s.describedBy}
        noun="URIs"
        placeholder={placeholder}
      />
    )}
  </Field>
);

/** What the switch does, said before it is saved. */
const KIND_CHANGE: Record<AppKind, string> = {
  INTEGRATED: "Os papéis e as permissões ficam guardados e deixam de ir no token.",
  CONTROLLED: "Quem já entra continua entrando, e os papéis guardados voltam a valer.",
};
/** Who decides what a person may do in the app. */
function KindRow({ app: a, manage, onDone }: { app: App; manage: boolean; onDone: () => void }) {
  const [kind, setKind] = useState(a.kind);
  return (
    <KvRow label="Tipo" help="Controlado usa os papéis e as permissões do Aegis; integrado usa o Aegis só para o login.">
      <EditValue
        manage={manage}
        label="Tipo do aplicativo"
        value={kindLabel(a.kind)}
        onOpen={() => setKind(a.kind)}
        submit={() => unwrap(client.PATCH("/admin/apps/{id}", { params: { path: { id: a.id } }, body: { kind } }))}
        ready={kind !== a.kind}
        onDone={() => (notify("success", "Tipo alterado."), onDone())}
      >
        <KindField value={kind} onChange={setKind} />
        <p className="text-sm text-warn" role="status">
          {kind !== a.kind && KIND_CHANGE[kind]}
        </p>
      </EditValue>
    </KvRow>
  );
}

/** The app's settings as rows, each edited in place: switches act at once, the others open a small form. */
function AppSettingRows({
  part,
  app: a,
  manage,
  onDone,
}: {
  /** the sign-in rows (own section) or the URI rows (in Detalhes) */
  part: "login" | "uris";
  app: App;
  manage: boolean;
  onDone: () => void;
}) {
  const [redirects, setRedirects] = useState(a.redirectUris);
  const [logout, setLogout] = useState(a.postLogoutRedirectUris);
  const [backchannel, setBackchannel] = useState(a.backchannelLogoutUri ?? "");
  const [color, setColor] = useState(a.brandColor);
  const act = useAct();
  const patch = (body: paths["/admin/apps/{id}"]["patch"]["requestBody"]["content"]["application/json"]) =>
    unwrap(client.PATCH("/admin/apps/{id}", { params: { path: { id: a.id } }, body }));
  const flip = (body: { requireMfa: boolean } | { googleLogin: boolean }, done: string) =>
    act.run(
      () => patch(body),
      () => (notify("success", done), onDone()),
    );
  return (
    <>
      {part === "login" && (
        <>
          <KvRow
            label="Segundo fator"
            help="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
            action={
              manage && (
                <Switch
                  checked={a.requireMfa}
                  disabled={act.busy}
                  aria-label="Exigir segundo fator"
                  onCheckedChange={(on) => flip({ requireMfa: on }, on ? "Segundo fator exigido." : "Segundo fator não é mais exigido.")}
                />
              )
            }
          >
            <ActionError error={act.error} />
            {a.requireMfa ? "Exigido em toda entrada" : "Não exigido"}
          </KvRow>
          <KvRow
            label="Entrar com o Google"
            help="A tela do Google mostra o nome do projeto cadastrado lá, não o deste aplicativo."
            action={
              manage && (
                <Switch
                  checked={a.googleLogin}
                  disabled={act.busy}
                  aria-label="Mostrar o botão do Google no login"
                  onCheckedChange={(on) => flip({ googleLogin: on }, on ? "Botão do Google ligado." : "Botão do Google desligado.")}
                />
              )
            }
          >
            {a.googleLogin ? "O login mostra o botão do Google" : "Desligado"}
          </KvRow>
          <KvRow label="Tela de login" help="Com a marca do aplicativo, o login e os e-mails mostram o ícone, o nome e a cor dele.">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <EditValue
                manage={manage}
                label="Tela de login"
                onOpen={() => setColor(a.brandColor)}
                submit={() => patch({ brandColor: color })}
                onDone={onDone}
                value={
                  a.brandColor ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="size-4 rounded border" style={{ background: a.brandColor }} />
                      Com a marca do aplicativo
                    </span>
                  ) : (
                    "Com a marca do Aegis"
                  )
                }
              >
                <SwitchRow
                  label="Usar a marca do aplicativo no login"
                  help="As telas de entrada e os e-mails passam a mostrar o ícone, o nome e a cor deste aplicativo, sem a marca do Aegis."
                  checked={color !== null}
                  onChange={(on) => setColor(on ? (a.brandColor ?? BRAND_START) : null)}
                />
                {color !== null && (
                  <div className="flex items-center gap-3">
                    <ColorPicker
                      label="Cor da marca"
                      value={color}
                      onChange={(c) => setColor(c.length === 4 ? c.replace(/[0-9a-f]/g, "$&$&") : c)}
                    />
                    <span className="text-sm">
                      Cor dos botões <code className="font-mono text-xs text-muted-foreground">{color}</code>
                    </span>
                  </div>
                )}
              </EditValue>
              <a href={previewUrl(a)} target="_blank" rel="noreferrer" className="text-link hover:underline">
                Ver a tela
              </a>
            </span>
          </KvRow>
        </>
      )}
      {part === "uris" && (
        <>
          <KvRow label="URIs de redirecionamento" help="Para onde o Aegis devolve a pessoa depois do login.">
            <EditValue
              manage={manage}
              label="URIs de redirecionamento"
              onOpen={() => setRedirects(a.redirectUris)}
              submit={() => patch({ redirectUris: redirects })}
              ready={redirects.length > 0}
              onDone={onDone}
              value={<UriList uris={a.redirectUris} empty="nenhuma" />}
            >
              {uriField(
                "URIs de redirecionamento",
                "Para onde o Aegis devolve a pessoa depois do login. Tem que ser idêntica à que o app envia, com http:// ou https://. Enter ou vírgula adiciona; dá para colar várias.",
                redirects,
                setRedirects,
                "https://app.exemplo.com.br/callback",
              )}
            </EditValue>
          </KvRow>
          <KvRow label="URIs pós-logout" help="Para onde o Aegis pode mandar a pessoa depois de sair.">
            <EditValue
              manage={manage}
              label="URIs pós-logout"
              onOpen={() => setLogout(a.postLogoutRedirectUris)}
              submit={() => patch({ postLogoutRedirectUris: logout })}
              onDone={onDone}
              value={<UriList uris={a.postLogoutRedirectUris} empty="nenhuma" />}
            >
              {uriField(
                "URIs pós-logout",
                "Para onde o Aegis pode mandar a pessoa depois de sair. Mesmas regras das URIs de redirecionamento.",
                logout,
                setLogout,
                "opcional",
              )}
            </EditValue>
          </KvRow>
          <KvRow label="Aviso de saída" help="O endereço que o Aegis chama quando a pessoa sai, para o aplicativo encerrar a sessão dela.">
            <EditValue
              manage={manage}
              label="Aviso de saída"
              onOpen={() => setBackchannel(a.backchannelLogoutUri ?? "")}
              submit={() => patch({ backchannelLogoutUri: backchannel.trim() || null })}
              onDone={onDone}
              value={<UriList uris={a.backchannelLogoutUri ? [a.backchannelLogoutUri] : []} empty="nenhum" />}
            >
              <TextField
                label="URL"
                name="backchannelLogoutUri"
                type="url"
                maxLength={URI_MAX}
                help="Deixe vazio para o aplicativo não ser avisado."
                placeholder="https://app.exemplo.com.br/auth/aegis/saida"
                value={backchannel}
                onChange={(e) => setBackchannel(e.target.value)}
              />
            </EditValue>
          </KvRow>
        </>
      )}
    </>
  );
}

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
type Perm = Res<"/admin/apps/{id}/permissions", "get">[number];

/** Roles (rows, paged) × permissions (columns) checkboxes. */
const toMap = (roles: Role[]) => new Map(roles.map((r) => [r.id, new Set(r.permissionIds)]));

/**
 * Permissions (rows, grouped by resource) x roles (columns). Clicks only change a local draft; "Aplicar" saves every
 * changed role in one request (one transaction, one audit event), "Descartar" goes back to the server state.
 * A resource row has a box per role that sets all of that resource's actions at once (dash = some of them).
 */
function RoleMatrix({
  appId,
  roles,
  perms,
  onSaved,
  forceOpen,
  closed,
  setClosed,
}: {
  appId: string;
  roles: Role[];
  perms: Perm[];
  onSaved: () => void;
  /** a search or a filter is on: show every match, whatever is collapsed */
  forceOpen?: boolean;
  /** collapsed resources (by path): their actions and sub-resources are hidden, the group box still works */
  closed: Set<string>;
  setClosed: (f: (c: Set<string>) => Set<string>) => void;
}) {
  const isClosed = (path: string) => !forceOpen && closed.has(path);
  const underClosed = (path: string) => !forceOpen && [...closed].some((c) => path.startsWith(`${c}.`));
  const flip = (path: string) => setClosed((c) => (c.has(path) ? new Set([...c].filter((x) => x !== path)) : new Set([...c, path])));
  const server = useMemo(() => toMap(roles), [roles]);
  const [draft, setDraft] = useState(server);
  useEffect(() => setDraft(toMap(roles)), [roles]);
  const act = useAct();
  const { roles: changed, cells } = changedRoles(server, draft);
  useLeaveGuard(cells > 0);
  const tree = resourceTree(perms);
  const set = (roleId: string, ids: string[], on: boolean) =>
    setDraft((d) => new Map(d).set(roleId, setMany(d.get(roleId) ?? new Set(), ids, on)));
  const apply = () =>
    act.run(
      () => unwrap(client.PUT("/admin/apps/{id}/role-permissions", { params: { path: { id: appId } }, body: { roles: changed } })),
      () => (notify("success", "Matriz aplicada."), onSaved()),
    );
  const pending = (roleId: string, permId: string) =>
    (server.get(roleId)?.has(permId) ?? false) !== (draft.get(roleId)?.has(permId) ?? false);

  return (
    <>
      <ActionError error={act.error} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Permissão</TableHead>
            {roles.map((r) => (
              <TableHead key={r.id} className="text-center">
                {r.name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {tree.map((g) => {
            const ids = g.ids;
            if (underClosed(g.path)) return null;
            const open = !isClosed(g.path);
            return (
              <Fragment key={g.path}>
                <TableRow className="bg-surface-2/60">
                  <TableCell className="font-mono font-semibold" style={{ paddingLeft: `${0.4 + g.depth * 1.25}rem` }} title={g.path}>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-label={`${open ? "Recolher" : "Expandir"} ${g.path}`}
                      onClick={() => flip(g.path)}
                      className="inline-flex items-center gap-1 rounded px-1 hover:text-foreground"
                    >
                      <ChevronRightIcon
                        className={cn("size-3.5 text-muted-foreground transition-transform duration-100", open && "rotate-90")}
                      />
                      {g.label}
                      {!open && <span className="ml-1 font-sans text-xs font-normal text-muted-foreground">({ids.length})</span>}
                    </button>
                  </TableCell>
                  {roles.map((r) => {
                    const st = groupState(draft.get(r.id) ?? new Set(), ids);
                    return (
                      <TableCell key={r.id} className="text-center">
                        <Checkbox
                          className="mx-auto"
                          aria-label={`${r.name}: todas as ações de ${g.path}`}
                          checked={st === "all" ? true : st === "some" ? "indeterminate" : false}
                          disabled={act.busy}
                          onCheckedChange={() => set(r.id, ids, st !== "all")}
                        />
                      </TableCell>
                    );
                  })}
                </TableRow>
                {open &&
                  g.perms.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground" style={{ paddingLeft: `${2 + g.depth * 1.25}rem` }}>
                        {p.action}
                      </TableCell>
                      {roles.map((r) => (
                        <TableCell key={r.id} className={cn("text-center", pending(r.id, p.id) && "bg-warn-bg")}>
                          <Checkbox
                            className="mx-auto"
                            aria-label={`${r.name} tem ${p.key}`}
                            checked={draft.get(r.id)?.has(p.id) ?? false}
                            disabled={act.busy}
                            onCheckedChange={(v) => set(r.id, [p.id], v === true)}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      <PendingBar count={cells} busy={act.busy} onApply={apply} onDiscard={() => setDraft(toMap(roles))} />
    </>
  );
}

/** a count with its noun: 1 papel, 2 papéis */
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/**
 * Papéis e permissões num arquivo JSON: exportar baixa o arquivo; importar soma ao que já existe (cria o que falta,
 * acerta as permissões dos papéis do arquivo) e nunca apaga. Serve para levar a configuração de um ambiente a outro.
 */
function AccessFileButtons({
  app,
  perms = [],
  roles = [],
  manage,
  onDone,
}: {
  app: App;
  perms?: Perm[];
  roles?: Role[];
  manage: boolean;
  onDone: () => void;
}) {
  const act = useAct();
  const input = useRef<HTMLInputElement>(null);
  const download = () => {
    const blob = new Blob([`${JSON.stringify(exportAccess(perms, roles), null, 2)}\n`], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${app.slug}-papeis-e-permissoes.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const load = async (f: File) => {
    if (f.size > ACCESS_FILE_MAX_BYTES) return notify("error", "Arquivo grande demais para papéis e permissões.");
    let file: ReturnType<typeof parseAccess>;
    try {
      file = parseAccess(await f.text());
    } catch (e) {
      return notify("error", (e as Error).message);
    }
    const plan = planImport(file, perms, roles);
    if (plan.nothing) return notify("info", `${app.name} já tem tudo o que o arquivo traz.`);
    const what = [
      plan.newPerms.length && `cria ${many(plan.newPerms.length, "permissão", "permissões")}`,
      plan.newRoles.length && `cria ${many(plan.newRoles.length, "papel", "papéis")}`,
      plan.changedRoles.length && `muda as permissões de ${plan.changedRoles.map((x) => x.name).join(", ")}`,
    ].filter(Boolean);
    if (!(await askConfirm(`Importar em ${app.name}? O arquivo ${what.join(", ")}, e não apaga nada.`, { actionLabel: "Importar" })))
      return;
    const p = { params: { path: { id: app.id } } };
    act.run(
      async () => {
        const permId = new Map(perms.map((x) => [`${x.resource}:${x.action}`, x.id]));
        // ponytail: uma chamada por item novo; trocar pela rota em lote quando ela existir
        for (const np of plan.newPerms) {
          const c = await unwrap(client.POST("/admin/apps/{id}/permissions", { ...p, body: np }));
          permId.set(`${c.resource}:${c.action}`, c.id);
        }
        const roleId = new Map(roles.map((x) => [x.name, x.id]));
        for (const nr of plan.newRoles) {
          const c = await unwrap(client.POST("/admin/apps/{id}/roles", { ...p, body: { name: nr.name, delegable: nr.delegable } }));
          roleId.set(c.name, c.id);
        }
        const set = [...plan.newRoles, ...plan.changedRoles].map((x) => ({
          roleId: roleId.get(x.name) ?? "",
          permissionIds: x.permissions.map((k) => permId.get(k) ?? ""),
        }));
        if (set.length) await unwrap(client.PUT("/admin/apps/{id}/role-permissions", { ...p, body: { roles: set } }));
      },
      () => (notify("success", "Papéis e permissões importados."), onDone()),
    );
  };
  return (
    <div className="flex items-center gap-2">
      <ActionError error={act.error} />
      <Button
        size="icon"
        aria-label="Exportar papéis e permissões"
        title="Exportar papéis e permissões"
        disabled={!perms.length && !roles.length}
        onClick={download}
      >
        <DownloadIcon />
      </Button>
      {manage && (
        <>
          <Button
            size="icon"
            aria-label="Importar papéis e permissões"
            title="Importar papéis e permissões"
            disabled={act.busy}
            onClick={() => input.current?.click()}
          >
            <UploadIcon />
          </Button>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = ""; // o mesmo arquivo de novo também dispara
              if (f) void load(f);
            }}
          />
        </>
      )}
    </div>
  );
}

function MatrixSection({ appId, roles, perms, onSaved }: { appId: string; roles?: Role[]; perms?: Perm[]; onSaved: () => void }) {
  const [q, setQ] = useUrlState("q.matriz");
  const [filters, setFilters] = useUrlFilters({}, "matriz.");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const inRole = new Set((roles ?? []).flatMap((r) => r.permissionIds));
  const top = (p: Perm) => p.resource.split(".")[0] ?? p.resource;
  const resources = [...new Set((perms ?? []).map(top))].sort();
  const shown = perms?.filter(
    (p) =>
      matches(q, p.key, p.resource, p.action) &&
      (!filters.resource || top(p) === filters.resource) &&
      (!filters.use || (filters.use === "used") === inRole.has(p.id)),
  );
  const groups = [...new Set((shown ?? []).map(top))];
  const narrowed = q.trim() !== "" || activeCount(filters) > 0;
  const fields: FilterField[] = [
    { key: "resource", label: "Recurso", all: "Todos os recursos", options: resources.map((r) => [r, r] as const) },
    {
      key: "use",
      label: "Uso",
      all: "Todas as permissões",
      options: [
        ["used", "Em algum papel"],
        ["unused", "Em nenhum papel"],
      ],
    },
  ];
  if (!roles?.length || !perms?.length) return <Empty>Crie pelo menos um papel e uma permissão.</Empty>;
  return (
    <section>
      {/* one line: what to see on the left, how much and how open on the right */}
      <TableToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut label="Buscar permissões na matriz" placeholder="Buscar permissões..." />
          <FilterMenu fields={fields} value={filters} onChange={setFilters} />
        </div>
        <div className="ml-auto flex items-center gap-3 text-xs">
          <span className="text-muted-foreground tabular-nums">
            {shown?.length === perms.length ? perms.length : `${shown?.length ?? 0} de ${perms.length}`} permissões
          </span>
          {!narrowed && groups.length > 1 && (
            <>
              <button type="button" className="text-link hover:underline" onClick={() => setClosed(() => new Set(groups))}>
                Recolher tudo
              </button>
              <button type="button" className="text-link hover:underline" onClick={() => setClosed(() => new Set())}>
                Expandir tudo
              </button>
            </>
          )}
        </div>
      </TableToolbar>
      {shown?.length ? (
        <RoleMatrix
          appId={appId}
          roles={roles}
          perms={shown}
          onSaved={onSaved}
          forceOpen={narrowed}
          closed={closed}
          setClosed={setClosed}
        />
      ) : (
        <Empty icon={<SearchXIcon />}>{q.trim() ? <>Nenhum resultado para “{q}”.</> : "Nenhuma permissão com esses filtros."}</Empty>
      )}
    </section>
  );
}

/**
 * One role's permissions in a side panel: the resource tree with one column (this role), a box per resource for the
 * whole branch, a search, and the same draft as the matrix ("Aplicar" saves with the batch endpoint, one audit event).
 */
function RolePermsSheet({
  appId,
  role,
  perms,
  onClose,
  onSaved,
}: {
  appId: string;
  role: Role | null;
  perms: Perm[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const key = role ? `${role.id}:${[...role.permissionIds].sort().join(",")}` : "";
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  // a new role, or the saved state after "Aplicar", resets the draft (keyed on the content)
  useEffect(() => {
    const [, ids = ""] = key.split(":");
    setDraft(new Set(ids ? ids.split(",") : []));
  }, [key]);
  const act = useAct();
  const server = new Set(role?.permissionIds ?? []);
  const diff = perms.filter((p) => draft.has(p.id) !== server.has(p.id)).length;
  useLeaveGuard(diff > 0);
  const shown = perms.filter((p) => matches(q, p.key, p.resource, p.action));
  const save = () =>
    role &&
    act.run(
      () =>
        unwrap(
          client.PUT("/admin/apps/{id}/role-permissions", {
            params: { path: { id: appId } },
            body: { roles: [{ roleId: role.id, permissionIds: [...draft].sort() }] },
          }),
        ),
      () => (notify("success", `Permissões de ${role.name} aplicadas.`), onSaved()),
    );
  const close = async (open: boolean) => {
    if (open) return;
    if (
      diff > 0 &&
      !(await askConfirm("Descartar as alterações? Há mudanças na matriz que ainda não foram aplicadas.", { actionLabel: "Descartar" }))
    )
      return;
    setQ("");
    onClose();
  };
  return (
    <Sheet open={!!role} onOpenChange={close}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Permissões de {role?.name}</SheetTitle>
          <SheetDescription>
            {draft.size} de {perms.length} permissões · {role?.delegable ? "delegável" : "não delegável"}
          </SheetDescription>
          <SearchInput
            value={q}
            onChange={setQ}
            label="Buscar permissões do papel"
            placeholder="Buscar permissões..."
            className="mt-2 w-full"
          />
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-2 py-3">
          <FormErrorLine error={act.error} />
          {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum resultado para “{q}”.</p>}
          {resourceTree(shown).map((n) => {
            const st = groupState(draft, n.ids);
            return (
              <Fragment key={n.path}>
                <div
                  className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-2"
                  style={{ paddingLeft: `${0.5 + n.depth * 1.25}rem` }}
                >
                  <Checkbox
                    id={`rp-${n.path}`}
                    checked={st === "all" ? true : st === "some" ? "indeterminate" : false}
                    disabled={act.busy}
                    onCheckedChange={() => setDraft((d) => setMany(d, n.ids, st !== "all"))}
                    aria-label={`Todas as ações de ${n.path}`}
                  />
                  <label htmlFor={`rp-${n.path}`} className="font-mono text-xs font-semibold">
                    {n.label}
                  </label>
                </div>
                {n.perms.map((p) => {
                  const changed = draft.has(p.id) !== server.has(p.id);
                  return (
                    <div
                      key={p.id}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-2",
                        changed && "bg-warn-bg hover:bg-warn-bg",
                      )}
                      style={{ paddingLeft: `${1.75 + n.depth * 1.25}rem` }}
                    >
                      <Checkbox
                        id={`rp-${p.id}`}
                        checked={draft.has(p.id)}
                        disabled={act.busy}
                        onCheckedChange={(v) => setDraft((d) => setMany(d, [p.id], v === true))}
                      />
                      <label htmlFor={`rp-${p.id}`} className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
                        <span className="text-sm">{p.action}</span>
                        <span className="truncate font-mono text-[11px] text-muted-foreground">{p.key}</span>
                      </label>
                    </div>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 border-t p-4">
          <span className={cn("text-sm", diff ? "text-warn" : "text-muted-foreground")}>
            {diff ? `${diff} ${diff === 1 ? "alteração não aplicada" : "alterações não aplicadas"}` : "Sem alterações"}
          </span>
          <span className="flex gap-2">
            <Button variant="ghost" disabled={!diff || act.busy} onClick={() => setDraft(new Set(server))}>
              Descartar
            </Button>
            <Button variant="default" disabled={!diff || act.busy} onClick={save}>
              Aplicar
            </Button>
          </span>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Rename a role or change "Delegável". Renaming changes the `roles` claim: apps that check the name must follow. */
function EditRole({
  role,
  open,
  onOpenChange,
  onDone,
}: {
  role: Role;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(role.name);
  const [delegable, setDelegable] = useState(role.delegable);
  const [claimed] = useState(() => new Set<string>());
  const act = useAct();
  useEffect(() => {
    if (open) setName(role.name), setDelegable(role.delegable);
  }, [open, role]);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...(name !== role.name ? { name } : {}), ...(delegable !== role.delegable ? { delegable } : {}) };
    if (!Object.keys(body).length) return onOpenChange(false);
    act.run(
      () => unwrap(client.PATCH("/admin/roles/{id}", { params: { path: { id: role.id } }, body })),
      () => (onOpenChange(false), notify("success", "Papel atualizado."), onDone()),
    );
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Editar papel"
        description="Mudar o nome muda o que vai no token (roles): apps que conferem o nome precisam mudar junto."
      >
        <form className="contents" onSubmit={save}>
          <FormErrors.Provider value={{ error: act.error, claimed }}>
            <DialogBody>
              <TextField
                label="Nome"
                name="name"
                required
                maxLength={64}
                pattern="[a-z][a-z0-9_\-]*"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <SwitchRow
                label="Delegável"
                help="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e quem tem essa permissão no Aegis."
                checked={delegable}
                onChange={setDelegable}
              />
              <FormErrorLine error={act.error} />
            </DialogBody>
          </FormErrors.Provider>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" disabled={act.busy}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UriList({ uris, empty }: { uris: string[]; empty: string }) {
  if (!uris.length) return <span className="text-muted-foreground">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {uris.map((u) => (
        <span key={u} className="max-w-full truncate rounded-md bg-foreground/9 px-2 py-0.5 font-mono text-xs" title={u}>
          {u}
        </span>
      ))}
    </div>
  );
}

/** Name, type badges and actions on top; the app's settings in a two-column card. */
function AppHeader({
  app: a,
  onIconChanged,
  manage,
}: {
  app: App;
  onIconChanged: () => void;
  /** catalog:manage: without it the page only shows */
  manage: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {manage ? (
          <AppIconEditor appId={a.id} url={a.iconUrl} name={a.name} onDone={onIconChanged} />
        ) : (
          <AppIcon id={a.id} url={a.iconUrl} name={a.name} size={44} />
        )}
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="min-w-0 text-xl font-semibold">
              {manage ? (
                <GroupName
                  name={a.name}
                  label="Nome do aplicativo"
                  max={120}
                  saved={() => "Nome alterado."}
                  inputClass="h-9 w-72 text-xl font-semibold"
                  save={(name) => unwrap(client.PATCH("/admin/apps/{id}", { params: { path: { id: a.id } }, body: { name } }))}
                  onDone={onIconChanged}
                />
              ) : (
                <span className="block truncate">{a.name}</span>
              )}
            </h1>
            <Badge tone={a.status === "SUSPENDED" ? "error" : "success"}>
              {a.status === "SUSPENDED" ? "Suspenso: ninguém entra" : "Ativo"}
            </Badge>
            <Badge tone={a.confidential ? "info" : "neutral"}>{a.confidential ? "Confidencial" : "Público"}</Badge>
            {a.kind === "INTEGRATED" && <Badge>Integrado</Badge>}
            {a.requireMfa && <Badge tone="warning">Exige segundo fator</Badge>}
          </div>
          <CopyField value={a.clientId} done="Client ID copiado." label="Copiar o client ID" className="mt-0.5 text-muted-foreground" />
        </div>
      </div>
    </div>
  );
}

/** Delete a whole resource branch: pick `panel` and `panel` + `panel.alerts` go; shows what will go first. */
function DeleteResource({ appId, perms, onDone }: { appId: string; perms: Perm[]; onDone: () => void }) {
  const [resource, setResource] = useState("");
  const paths = [...new Set(perms.flatMap((p) => p.resource.split(".").map((_, i, a) => a.slice(0, i + 1).join("."))))].sort();
  const going = perms.filter((p) => p.resource === resource || p.resource.startsWith(`${resource}.`));
  return (
    <FormDialog
      trigger="Excluir um recurso"
      triggerIcon={<Trash2Icon />}
      title="Excluir um recurso"
      description="Apaga todas as permissões do recurso e dos sub-recursos dele. Os papéis perdem essas permissões."
      submitLabel={going.length ? `Excluir ${going.length} permiss${going.length === 1 ? "ão" : "ões"}` : "Excluir"}
      submit={async () => {
        if (!resource) throw new Error("Escolha o recurso.");
        if (!(await askConfirm(`Excluir ${going.length} permissões de "${resource}"? Não dá para desfazer.`)))
          throw new Error("Cancelado.");
        const r = await unwrap(client.POST("/admin/apps/{id}/permissions/delete", { params: { path: { id: appId } }, body: { resource } }));
        notify("success", `${r.deleted.length} permissões excluídas.`);
      }}
      onDone={() => (setResource(""), onDone())}
    >
      <Field label="Recurso" name="resource">
        {(id) => (
          <Select value={resource} onValueChange={setResource}>
            <SelectTrigger id={id}>
              <SelectValue placeholder="Escolha" />
            </SelectTrigger>
            <SelectContent>
              {paths.map((p) => (
                <SelectItem key={p} value={p}>
                  <span className="font-mono text-xs">{p}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      {resource && (
        <div className="rounded-lg border bg-surface-2 p-3 text-xs">
          <div className="mb-1.5 font-medium">Vão sair {going.length}:</div>
          <ul className="grid max-h-40 gap-0.5 overflow-y-auto font-mono">
            {going.map((p) => (
              <li key={p.id}>{p.key}</li>
            ))}
          </ul>
        </div>
      )}
    </FormDialog>
  );
}

/** Deleting the app: typed slug to confirm; the orgs that had it lose it too. */
/** Deleting the app: a red-tinted box with a warning icon and a solid red button, the one loud thing on the page. */
function AppDanger({
  app: a,
  counts,
  busy,
  toggleStatus,
}: {
  app: App;
  counts: { roles: number; perms: number };
  busy: boolean;
  toggleStatus: () => void;
}) {
  const suspended = a.status === "SUSPENDED";
  return (
    <DangerZone>
      <DangerRow
        icon={suspended ? <PlayCircleIcon aria-hidden /> : <PauseCircleIcon aria-hidden />}
        title={suspended ? "Reativar o aplicativo" : "Suspender o aplicativo"}
        text={suspended ? "As pessoas voltam a entrar no app." : "Ninguém entra no app e as sessões abertas são encerradas até reativar."}
        action={
          <Button variant={suspended ? "default" : "destructive"} disabled={busy} onClick={toggleStatus}>
            {suspended ? "Reativar" : "Suspender"}
          </Button>
        }
      />
      <DangerRow
        icon={<Trash2Icon aria-hidden />}
        title="Excluir este aplicativo"
        text="Apaga o app, os papéis e as permissões, e tira o acesso de todas as organizações que o usam."
        action={
          <ConfirmDialog
            trigger={<Button variant="danger">Excluir aplicativo</Button>}
            title={`Excluir ${a.name}?`}
            description={`${many(counts.roles, "papel", "papéis")} e ${many(counts.perms, "permissão", "permissões")} são apagados, e as organizações perdem o acesso. Não dá para desfazer.`}
            confirmWord={a.slug}
            actionLabel="Excluir aplicativo"
            onConfirm={async () => {
              await unwrap(client.DELETE("/admin/apps/{id}", { params: { path: { id: a.id } } }));
              notify("success", `${a.name} excluído.`);
              navigate(href("apps"));
            }}
          />
        }
      />
    </DangerZone>
  );
}

/** The overview tab: every setting of the app as label/value rows, in three cards. */
function AppDetails({
  items,
  app: a,
  onChanged,
  manage,
  busy,
  rotate,
  counts,
  toggleStatus,
}: {
  counts: { roles: number; perms: number };
  toggleStatus: () => void;
  items: [string, React.ReactNode, string?][];
  app: App;
  onChanged: () => void;
  manage: boolean;
  busy: boolean;
  rotate: () => void;
}) {
  return (
    <div>
      <SettingsGroup title="Detalhes" kv>
        {items.map(([k, v, help]) => (
          <KvRow key={k} label={k} help={help}>
            {v}
          </KvRow>
        ))}
        <KindRow app={a} manage={manage} onDone={onChanged} />
        <AppSettingRows part="uris" app={a} manage={manage} onDone={onChanged} />
        {a.confidential && (
          <KvRow
            label="Client secret"
            help="O Aegis guarda só um resumo: o secret aparece uma vez, ao ser gerado."
            action={
              manage && (
                <Button size="sm" disabled={busy} onClick={rotate}>
                  Gerar novo
                </Button>
              )
            }
          >
            <code className="font-mono text-xs text-muted-foreground">{a.clientSecretHint ?? "aegis_cs_"}••••••••••••</code>
          </KvRow>
        )}
      </SettingsGroup>
      <SettingsGroup title="Login" description="Como as pessoas entram neste app." kv>
        <AppSettingRows part="login" app={a} manage={manage} onDone={onChanged} />
      </SettingsGroup>
      {manage && (
        <>
          <SettingsGroup title="Integração" description="Como o servidor do app conversa com o Aegis." kv>
            <AppProvisioning app={a} onDone={onChanged} />
            <AppWebhook app={a} />
          </SettingsGroup>
          <AppDanger app={a} counts={counts} busy={busy} toggleStatus={toggleStatus} />
        </>
      )}
    </div>
  );
}

/** The settings of an app as label/value rows. */
function appItems(a: App): [string, React.ReactNode, string?][] {
  return [
    ["Client ID", <CopyField key="cid" value={a.clientId} done="Client ID copiado." label="Copiar o client ID" />],
    [
      "Slug",
      <code key="slug" className="font-mono text-xs">
        {a.slug}
      </code>,
    ],
    [
      "Cliente",
      a.confidential ? "Confidencial (com client secret)" : "Público (só PKCE)",
      "Confidencial roda num servidor e tem client secret; público roda no navegador ou no celular e usa só PKCE.",
    ],
  ];
}

/** Suspend / reactivate the app, and the bulk delete of roles and permissions (with their selections). */
function useAppActions({
  params,
  app,
  act,
  roleIds,
  permIds,
  reloadAll,
}: {
  params: { params: { path: { id: string } } };
  app: { data?: App; reload: () => void };
  act: ReturnType<typeof useAct>;
  roleIds: string[];
  permIds: string[];
  reloadAll: () => void;
}) {
  const toggleStatus = async () => {
    const a0 = app.data;
    if (!a0) return;
    const suspend = a0.status !== "SUSPENDED";
    if (
      suspend &&
      !(await askConfirm(`Suspender ${a0.name}? Ninguém entra nele e os tokens de renovação são revogados até reativar.`, {
        danger: true,
        icon: <PauseCircleIcon />,
      }))
    )
      return;
    act.run(
      () => unwrap(client.POST(suspend ? "/admin/apps/{id}/suspend" : "/admin/apps/{id}/unsuspend", params)),
      () => (notify("success", suspend ? `${a0.name} suspenso.` : `${a0.name} reativado.`), app.reload()),
    );
  };
  const selRoles = useSelection(roleIds);
  const selPerms = useSelection(permIds);
  const bulkDelete = async (kind: "roles" | "perms") => {
    const sel = kind === "roles" ? selRoles : selPerms;
    if (!(await askConfirm(`Excluir ${sel.count} ${kind === "roles" ? "papéis" : "permissões"}? Não dá para desfazer.`))) return;
    act.run(
      () =>
        unwrap(
          kind === "roles"
            ? client.POST("/admin/apps/{id}/roles/delete", { ...params, body: { roleIds: sel.ids } })
            : client.POST("/admin/apps/{id}/permissions/delete", { ...params, body: { permissionIds: sel.ids } }),
        ),
      () => (notify("success", `${sel.count} excluíd${sel.count === 1 ? "o" : "os"}.`), sel.clear(), reloadAll()),
    );
  };
  return { toggleStatus, selRoles, selPerms, bulkDelete };
}

const countsOf = (roles?: Role[], perms?: Perm[]) => ({ roles: roles?.length ?? 0, perms: perms?.length ?? 0 });

/** Only for a controlled app: an integrated one keeps its own permissions, and these wait, stored, for a switch back. */
const AccessTabs = ({ kind, roles, perms }: { kind: AppKind; roles?: number; perms?: number }) =>
  kind === "CONTROLLED" && (
    <>
      <TabsTrigger value="roles" className={bandTab}>
        Papéis <TabCount n={roles} />
      </TabsTrigger>
      <TabsTrigger value="perms" className={bandTab}>
        Permissões <TabCount n={perms} />
      </TabsTrigger>
      <TabsTrigger value="matrix" className={bandTab}>
        Matriz
      </TabsTrigger>
    </>
  );

export default function AppDetail({ id }: { id: string }) {
  const manage = usePermissions(null).can("catalog:manage");
  const params = { params: { path: { id } } };
  const app = useLoad(() => unwrap(client.GET("/admin/apps/{id}", params)), [id]);
  const roles = useLoad(() => unwrap(client.GET("/admin/apps/{id}/roles", params)), [id]);
  const perms = useLoad(() => unwrap(client.GET("/admin/apps/{id}/permissions", params)), [id]);
  const act = useAct();
  const [roleName, setRoleName] = useState("");
  const [delegable, setDelegable] = useState(false);
  const [resource, setResource] = useState("");
  const [action, setAction] = useState("");
  const [qRoles, setQRoles] = useUrlState("q.papeis");
  const shownRoles = roles.data?.filter((r) => matches(qRoles, r.name));
  const pagedRoles = usePaged(shownRoles);
  const [editing, setEditing] = useState<Role | null>(null);
  const [permsOfId, setPermsOfId] = useState<string | null>(null);
  const setPermsOf = (r: Role) => setPermsOfId(r.id);
  // the live row (after "Aplicar" the list reloads and the panel shows the saved state)
  const permsOf = roles.data?.find((r) => r.id === permsOfId) ?? null;
  const [qPerms, setQPerms] = useUrlState("q.permissoes");
  const shownPerms = perms.data?.filter((p) => matches(qPerms, p.key, p.resource, p.action));
  const pagedPerms = usePaged(shownPerms);

  const reloadAll = () => (roles.reload(), perms.reload());
  const { toggleStatus, selRoles, selPerms, bulkDelete } = useAppActions({
    params,
    app,
    act,
    roleIds: manage ? pagedRoles.items.map((r) => r.id) : [],
    permIds: manage ? pagedPerms.items.map((p) => p.id) : [],
    reloadAll,
  });
  const rotate = async () => {
    if (!(await askConfirm("Gerar um novo client secret? O secret atual para de funcionar na hora.", { danger: true }))) return;
    act.run(async () => {
      const secret = (await unwrap(client.POST("/admin/apps/{id}/rotate-secret", params))).clientSecret;
      if (secret && a)
        showLink({
          title: `Novas credenciais de ${a.name}`,
          text: "Troque no servidor do aplicativo: o secret não aparece de novo.",
          link: secret,
          clientId: a.clientId,
        });
    });
  };

  const a = app.data;
  const [tab, setTab] = useState("overview");
  if (isForbidden(app.error)) return <NoAccess what="este aplicativo" />;
  return (
    <>
      <LoadFailed l={app} shown={!!a} />
      {app.loading && <Loading what="aplicativo" shape="page" />}
      {a && (
        <Tabs value={tab} onValueChange={setTab}>
          <PageBand header={<AppHeader app={a} onIconChanged={app.reload} manage={manage} />}>
            <TabsTrigger value="overview" className={bandTab}>
              Visão geral
            </TabsTrigger>
            <AccessTabs kind={a.kind} roles={roles.data?.length} perms={perms.data?.length} />
            <TabsTrigger value="audit" className={bandTab}>
              Auditoria
            </TabsTrigger>
          </PageBand>
          <ActionError error={act.error} />
          <TabsContent value="overview">
            <AppDetails
              items={appItems(a)}
              app={a}
              onChanged={app.reload}
              manage={manage}
              busy={act.busy}
              rotate={rotate}
              counts={countsOf(roles.data, perms.data)}
              toggleStatus={toggleStatus}
            />
          </TabsContent>
          <TabsContent value="roles">
            <TableToolbar
              className="mb-2"
              end={
                <>
                  <AccessFileButtons app={a} perms={perms.data} roles={roles.data} manage={manage} onDone={reloadAll} />
                  {manage && (
                    <FormDialog
                      trigger="Novo papel"
                      create
                      title="Criar papel"
                      submitLabel="Criar"
                      submit={() => unwrap(client.POST("/admin/apps/{id}/roles", { ...params, body: { name: roleName, delegable } }))}
                      onDone={() => (setRoleName(""), roles.reload())}
                    >
                      <TextField
                        label="Nome"
                        name="name"
                        required
                        maxLength={64}
                        pattern="[a-z][a-z0-9_\-]*"
                        value={roleName}
                        onChange={(e) => setRoleName(e.target.value)}
                      />
                      <SwitchRow
                        label="Delegável"
                        help="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e quem tem essa permissão no Aegis."
                        checked={delegable}
                        onChange={setDelegable}
                      />
                    </FormDialog>
                  )}
                </>
              }
            >
              <SearchInput value={qRoles} onChange={setQRoles} shortcut label="Buscar papéis" placeholder="Buscar papéis..." />
            </TableToolbar>
            <ErrorBanner error={roles.error} onRetry={roles.reload} />
            <ListState loading={roles.loading} empty={roles.data?.length === 0 && "Nenhum papel."} what="papéis">
              <SelectionBar sel={selRoles} noun={["papel", "papéis"]}>
                <Button size="sm" variant="destructive" disabled={act.busy} onClick={() => bulkDelete("roles")}>
                  Excluir
                </Button>
              </SelectionBar>
              <IfResults list={shownRoles} q={qRoles}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <SelectAllBox sel={selRoles} label="Selecionar os papéis da página" />
                      </TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Permissões</TableHead>
                      <TableHead>
                        Delegável{" "}
                        <HelpTip
                          small
                          text="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e quem tem essa permissão no Aegis."
                          label="Ajuda: Delegável"
                        />
                      </TableHead>
                      <TableHead>
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedRoles.items.map((r) => (
                      <TableRow
                        key={r.id}
                        className="cursor-pointer"
                        onClick={(e) => !(e.target as Element).closest("button, a, [role=menuitem]") && setPermsOf(r)}
                      >
                        <TableCell>{manage && <SelectBox sel={selRoles} id={r.id} label={`Selecionar ${r.name}`} />}</TableCell>
                        <TableCell className="font-medium">{r.name}</TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {r.permissionIds.length} de {perms.data?.length ?? 0}
                        </TableCell>
                        <TableCell>{r.delegable ? "sim" : "não"}</TableCell>
                        <TableCell>
                          {manage && (
                            <RowActions
                              label={`Ações do papel ${r.name}`}
                              disabled={act.busy}
                              actions={[
                                { label: "Editar permissões", icon: <ListChecksIcon />, onSelect: () => setPermsOf(r) },
                                { label: "Editar", icon: <PencilIcon />, onSelect: () => setEditing(r) },
                                {
                                  label: "Excluir",
                                  icon: <Trash2Icon />,
                                  danger: true,
                                  onSelect: () =>
                                    void askConfirm(`Excluir o papel ${r.name}? Quem tem esse papel perde as permissões dele.`).then(
                                      (ok) => {
                                        if (ok)
                                          act.run(
                                            () => unwrap(client.DELETE("/admin/roles/{id}", { params: { path: { id: r.id } } })),
                                            reloadAll,
                                          );
                                      },
                                    ),
                                },
                              ]}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </IfResults>
            </ListState>
            <Pager paged={pagedRoles} noun="papéis" />
            <RolePermsSheet appId={id} role={permsOf} perms={perms.data ?? []} onClose={() => setPermsOfId(null)} onSaved={roles.reload} />
            {editing && <EditRole role={editing} open onOpenChange={(o) => !o && setEditing(null)} onDone={reloadAll} />}
          </TabsContent>
          <TabsContent value="perms">
            <TableToolbar
              className="mb-2"
              end={
                <>
                  <AccessFileButtons app={a} perms={perms.data} roles={roles.data} manage={manage} onDone={reloadAll} />
                  {manage && (
                    <>
                      {(perms.data?.length ?? 0) > 0 && <DeleteResource appId={id} perms={perms.data ?? []} onDone={reloadAll} />}
                      <FormDialog
                        trigger="Nova permissão"
                        create
                        title="Criar permissão"
                        submitLabel="Criar"
                        submit={() => unwrap(client.POST("/admin/apps/{id}/permissions", { ...params, body: { resource, action } }))}
                        onDone={() => (setResource(""), setAction(""), perms.reload())}
                      >
                        <TextField
                          label="Recurso"
                          name="resource"
                          help="Use ponto para sub-recursos: panel.alerts. Na matriz, a caixa de panel marca todo o ramo."
                          required
                          maxLength={128}
                          pattern="[a-z][a-z0-9_\-]*(\.[a-z][a-z0-9_\-]*)*"
                          placeholder="files ou panel.alerts"
                          value={resource}
                          onChange={(e) => setResource(e.target.value)}
                        />
                        <TextField
                          label="Ação"
                          name="action"
                          required
                          maxLength={64}
                          pattern="[a-z][a-z0-9_\-]*"
                          value={action}
                          onChange={(e) => setAction(e.target.value)}
                        />
                      </FormDialog>
                    </>
                  )}
                </>
              }
            >
              <SearchInput value={qPerms} onChange={setQPerms} shortcut label="Buscar permissões" placeholder="Buscar permissões..." />
            </TableToolbar>
            <ErrorBanner error={perms.error} onRetry={perms.reload} />
            <ListState loading={perms.loading} empty={perms.data?.length === 0 && "Nenhuma permissão."} what="permissões">
              <SelectionBar sel={selPerms} noun={["permissão", "permissões"]}>
                <Button size="sm" variant="destructive" disabled={act.busy} onClick={() => bulkDelete("perms")}>
                  Excluir
                </Button>
              </SelectionBar>
              <IfResults list={shownPerms} q={qPerms}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <SelectAllBox sel={selPerms} label="Selecionar as permissões da página" />
                      </TableHead>
                      <TableHead>Chave</TableHead>
                      <TableHead>Recurso</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedPerms.items.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{manage && <SelectBox sel={selPerms} id={p.id} label={`Selecionar ${p.key}`} />}</TableCell>
                        <TableCell className="font-mono text-xs">{p.key}</TableCell>
                        <TableCell>{p.resource}</TableCell>
                        <TableCell>{p.action}</TableCell>
                        <TableCell>
                          {manage && (
                            <RowActions
                              label={`Ações da permissão ${p.key}`}
                              disabled={act.busy}
                              actions={[
                                {
                                  label: "Excluir",
                                  icon: <Trash2Icon />,
                                  danger: true,
                                  onSelect: () =>
                                    void askConfirm(`Excluir a permissão ${p.key}? Os papéis perdem essa permissão.`).then((ok) => {
                                      if (ok)
                                        act.run(
                                          () => unwrap(client.DELETE("/admin/permissions/{id}", { params: { path: { id: p.id } } })),
                                          reloadAll,
                                        );
                                    }),
                                },
                              ]}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </IfResults>
            </ListState>
            <Pager paged={pagedPerms} noun="permissões" />
          </TabsContent>
          <TabsContent value="matrix">
            <MatrixSection appId={id} roles={roles.data} perms={perms.data} onSaved={roles.reload} />
          </TabsContent>
          <TabsContent value="audit">
            <AuditEvents appId={id} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
