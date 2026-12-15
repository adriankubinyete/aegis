import { PencilIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import { ChipInput } from "@/components/chip-input";
import { PendingBar } from "@/components/pending-bar";
import { RowActions } from "@/components/row-actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { notify } from "@/components/ui/sonner";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { isRedirectUri, redirectUriProblem } from "@/lib/chips";
import { changedRoles, groupState, resourceTree, setMany } from "@/lib/matrix";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { useLeaveGuard } from "../router";
import {
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  FormErrors,
  Loading,
  PageTitle,
  Secret,
  Section,
  SwitchRow,
  TextField,
  URI_LIST_ITEMS,
  URI_MAX,
  useAct,
  useLoad,
} from "../ui";

type App = Res<"/admin/apps/{id}", "get">;

function EditApp({ app, onDone }: { app: App; onDone: () => void }) {
  const [name, setName] = useState(app.name);
  const [redirects, setRedirects] = useState(app.redirectUris);
  const [logout, setLogout] = useState(app.postLogoutRedirectUris);
  const [mfa, setMfa] = useState(app.requireMfa);
  return (
    <FormDialog
      trigger="Editar"
      title="Editar aplicativo"
      submit={() =>
        unwrap(
          client.PATCH("/admin/apps/{id}", {
            params: { path: { id: app.id } },
            body: { name, redirectUris: redirects, postLogoutRedirectUris: logout, requireMfa: mfa },
          }),
        )
      }
      onDone={onDone}
    >
      <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Field
        label="URIs de redirecionamento"
        name="redirectUris"
        help="Para onde o Aegis devolve a pessoa depois do login. Tem que ser idêntica à que o app envia, com http:// ou https://. Enter ou vírgula adiciona; dá para colar várias."
      >
        {(id, s) => (
          <ChipInput
            id={id}
            maxLength={URI_MAX}
            value={redirects}
            onChange={(v) => {
              s.onEdit();
              setRedirects(v);
            }}
            max={URI_LIST_ITEMS}
            validate={isRedirectUri}
            problem={redirectUriProblem}
            invalid={s.invalid}
            describedBy={s.describedBy}
            noun="URIs"
            placeholder="https://app.exemplo.com.br/callback"
          />
        )}
      </Field>
      <Field
        label="URIs pós-logout"
        name="postLogoutRedirectUris"
        help="Para onde o Aegis pode mandar a pessoa depois de sair. Mesmas regras das URIs de redirecionamento."
      >
        {(id, s) => (
          <ChipInput
            id={id}
            maxLength={URI_MAX}
            value={logout}
            onChange={(v) => {
              s.onEdit();
              setLogout(v);
            }}
            max={URI_LIST_ITEMS}
            validate={isRedirectUri}
            problem={redirectUriProblem}
            invalid={s.invalid}
            describedBy={s.describedBy}
            noun="URIs"
            placeholder="opcional"
          />
        )}
      </Field>
      <SwitchRow
        label="Exigir segundo fator"
        help="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
        checked={mfa}
        onChange={setMfa}
      />
    </FormDialog>
  );
}

/** The pager, only once the list has rows (not while loading or empty). */
const pagerIfAny = (paged: ReturnType<typeof usePaged<unknown>>, noun: string) =>
  paged.total > 0 ? <Pager paged={paged} noun={noun} /> : undefined;

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
type Perm = Res<"/admin/apps/{id}/permissions", "get">[number];

/** Roles (rows, paged) × permissions (columns) checkboxes. */
const toMap = (roles: Role[]) => new Map(roles.map((r) => [r.id, new Set(r.permissionIds)]));

/**
 * Permissions (rows, grouped by resource) x roles (columns). Clicks only change a local draft; "Aplicar" saves every
 * changed role in one request (one transaction, one audit event), "Descartar" goes back to the server state.
 * A resource row has a box per role that sets all of that resource's actions at once (dash = some of them).
 */
function RoleMatrix({ appId, roles, perms, onSaved }: { appId: string; roles: Role[]; perms: Perm[]; onSaved: () => void }) {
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
      <ErrorBanner error={act.error} />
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
            return (
              <Fragment key={g.path}>
                <TableRow className="bg-surface-2/60">
                  <TableCell className="font-mono font-semibold" style={{ paddingLeft: `${0.75 + g.depth * 1.25}rem` }} title={g.path}>
                    {g.label}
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
                {g.perms.map((p) => (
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

function MatrixSection({ appId, roles, perms, onSaved }: { appId: string; roles?: Role[]; perms?: Perm[]; onSaved: () => void }) {
  return (
    <Section title="Matriz de papéis × permissões">
      {roles?.length && perms?.length ? (
        <RoleMatrix appId={appId} roles={roles} perms={perms} onSaved={onSaved} />
      ) : (
        <Empty>Crie pelo menos um papel e uma permissão.</Empty>
      )}
    </Section>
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
              <ErrorBanner error={act.error} />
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
                help="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e a equipe da plataforma."
                checked={delegable}
                onChange={setDelegable}
              />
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

export default function AppDetail({ id }: { id: string }) {
  const params = { params: { path: { id } } };
  const app = useLoad(() => unwrap(client.GET("/admin/apps/{id}", params)), [id]);
  const roles = useLoad(() => unwrap(client.GET("/admin/apps/{id}/roles", params)), [id]);
  const perms = useLoad(() => unwrap(client.GET("/admin/apps/{id}/permissions", params)), [id]);
  const act = useAct();
  const [secret, setSecret] = useState<string>();
  const [roleName, setRoleName] = useState("");
  const [delegable, setDelegable] = useState(false);
  const [resource, setResource] = useState("");
  const [action, setAction] = useState("");
  const pagedRoles = usePaged(roles.data);
  const [editing, setEditing] = useState<Role | null>(null);
  const pagedPerms = usePaged(perms.data);

  const reloadAll = () => (roles.reload(), perms.reload());
  const rotate = () => {
    if (!confirm("Gerar um novo client secret? O secret atual para de funcionar.")) return;
    act.run(async () => setSecret((await unwrap(client.POST("/admin/apps/{id}/rotate-secret", params))).clientSecret ?? undefined));
  };

  const a = app.data;
  return (
    <>
      <p>
        <a className="text-link underline" href={href("apps")}>
          ← Aplicativos
        </a>
      </p>
      <ErrorBanner error={app.error} />
      {app.loading && <Loading what="aplicativo" />}
      {a && (
        <>
          <div className="flex items-center justify-between">
            <PageTitle>{a.name}</PageTitle>
            <div className="flex gap-2">
              <EditApp app={a} onDone={app.reload} />
              <Button onClick={rotate} disabled={act.busy || !a.confidential}>
                Gerar novo secret
              </Button>
            </div>
          </div>
          {secret && <Secret label="Novo client secret." value={secret} onDismiss={() => setSecret(undefined)} />}
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Slug</dt>
            <dd>{a.slug}</dd>
            <dt className="text-muted-foreground">Client ID</dt>
            <dd className="font-mono text-xs">{a.clientId}</dd>
            <dt className="text-muted-foreground">Tipo</dt>
            <dd>{a.confidential ? "confidencial" : "público"}</dd>
            <dt className="text-muted-foreground">Exigir segundo fator</dt>
            <dd>{a.requireMfa ? "sim" : "não"}</dd>
            <dt className="text-muted-foreground">URIs de redirecionamento</dt>
            <dd className="break-all">{a.redirectUris.join(", ")}</dd>
            <dt className="text-muted-foreground">URIs pós-logout</dt>
            <dd className="break-all">{a.postLogoutRedirectUris.join(", ") || "nenhuma"}</dd>
          </dl>
        </>
      )}
      <ErrorBanner error={act.error} />

      <Section title="Papéis">
        <TableToolbar className="mb-2" pager={pagerIfAny(pagedRoles, "papéis")}>
          <FormDialog
            trigger="Novo papel"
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
              help="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e a equipe da plataforma."
              checked={delegable}
              onChange={setDelegable}
            />
          </FormDialog>
        </TableToolbar>
        <ErrorBanner error={roles.error} />
        {roles.loading ? (
          <Loading what="papéis" />
        ) : roles.data?.length === 0 ? (
          <Empty>Nenhum papel.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>
                  Delegável{" "}
                  <HelpTip
                    small
                    text="Administradores da organização podem dar e tirar este papel dos membros. Sem isso, só o dono da organização e a equipe da plataforma."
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
                <TableRow key={r.id}>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{r.delegable ? "sim" : "não"}</TableCell>
                  <TableCell>
                    <RowActions
                      label={`Ações do papel ${r.name}`}
                      disabled={act.busy}
                      actions={[
                        { label: "Editar", icon: <PencilIcon />, onSelect: () => setEditing(r) },
                        {
                          label: "Excluir",
                          icon: <Trash2Icon />,
                          danger: true,
                          onSelect: () =>
                            confirm(`Excluir o papel ${r.name}?`) &&
                            act.run(() => unwrap(client.DELETE("/admin/roles/{id}", { params: { path: { id: r.id } } })), reloadAll),
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {editing && <EditRole role={editing} open onOpenChange={(o) => !o && setEditing(null)} onDone={reloadAll} />}
      </Section>

      <Section title="Permissões">
        <TableToolbar className="mb-2" pager={pagerIfAny(pagedPerms, "permissões")}>
          <FormDialog
            trigger="Nova permissão"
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
        </TableToolbar>
        <ErrorBanner error={perms.error} />
        {perms.loading ? (
          <Loading what="permissões" />
        ) : perms.data?.length === 0 ? (
          <Empty>Nenhuma permissão.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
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
                  <TableCell className="font-mono text-xs">{p.key}</TableCell>
                  <TableCell>{p.resource}</TableCell>
                  <TableCell>{p.action}</TableCell>
                  <TableCell>
                    <RowActions
                      label={`Ações da permissão ${p.key}`}
                      disabled={act.busy}
                      actions={[
                        {
                          label: "Excluir",
                          icon: <Trash2Icon />,
                          danger: true,
                          onSelect: () =>
                            confirm(`Excluir a permissão ${p.key}?`) &&
                            act.run(() => unwrap(client.DELETE("/admin/permissions/{id}", { params: { path: { id: p.id } } })), reloadAll),
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <MatrixSection appId={id} roles={roles.data} perms={perms.data} onSaved={roles.reload} />
    </>
  );
}
