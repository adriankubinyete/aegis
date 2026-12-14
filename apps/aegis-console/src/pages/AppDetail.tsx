import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { client, type Res, unwrap } from "../api";
import {
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  Loading,
  lines,
  PageTitle,
  Secret,
  Section,
  SwitchRow,
  TextField,
  URI_LIST_MAX,
  useAct,
  useLoad,
} from "../ui";

type App = Res<"/admin/apps/{id}", "get">;

function EditApp({ app, onDone }: { app: App; onDone: () => void }) {
  const [name, setName] = useState(app.name);
  const [redirects, setRedirects] = useState(app.redirectUris.join("\n"));
  const [logout, setLogout] = useState(app.postLogoutRedirectUris.join("\n"));
  const [mfa, setMfa] = useState(app.requireMfa);
  return (
    <FormDialog
      trigger="Editar"
      title="Editar aplicativo"
      submit={() =>
        unwrap(
          client.PATCH("/admin/apps/{id}", {
            params: { path: { id: app.id } },
            body: { name, redirectUris: lines(redirects), postLogoutRedirectUris: lines(logout), requireMfa: mfa },
          }),
        )
      }
      onDone={onDone}
    >
      <TextField label="Nome" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="URIs de redirecionamento (uma por linha)">
        {(id) => <Textarea id={id} required maxLength={URI_LIST_MAX} value={redirects} onChange={(e) => setRedirects(e.target.value)} />}
      </Field>
      <Field label="URIs pós-logout (uma por linha)">
        {(id) => <Textarea id={id} maxLength={URI_LIST_MAX} value={logout} onChange={(e) => setLogout(e.target.value)} />}
      </Field>
      <SwitchRow label="Exigir segundo fator" checked={mfa} onChange={setMfa} />
    </FormDialog>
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

  const reloadAll = () => (roles.reload(), perms.reload());
  const rotate = () => {
    if (!confirm("Gerar um novo client secret? O secret atual para de funcionar.")) return;
    act.run(async () => setSecret((await unwrap(client.POST("/admin/apps/{id}/rotate-secret", params))).clientSecret ?? undefined));
  };
  const setLink = (roleId: string, permissionId: string, on: boolean) => {
    const p = { params: { path: { id: roleId, permissionId } } };
    act.run(
      () =>
        unwrap(
          on
            ? client.PUT("/admin/roles/{id}/permissions/{permissionId}", p)
            : client.DELETE("/admin/roles/{id}/permissions/{permissionId}", p),
        ),
      roles.reload,
    );
  };

  const a = app.data;
  return (
    <>
      <p>
        <a className="text-link underline" href="#/apps">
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
        <div className="mb-2">
          <FormDialog
            trigger="Novo papel"
            title="Criar papel"
            submitLabel="Criar"
            submit={() => unwrap(client.POST("/admin/apps/{id}/roles", { ...params, body: { name: roleName, delegable } }))}
            onDone={() => (setRoleName(""), roles.reload())}
          >
            <TextField
              label="Nome"
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
            />
            <SwitchRow label="Delegável (administradores da organização podem atribuir)" checked={delegable} onChange={setDelegable} />
          </FormDialog>
        </div>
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
                <TableHead>Delegável</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.data?.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{r.delegable ? <Badge>delegável</Badge> : "não"}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={act.busy}
                      onClick={() =>
                        confirm(`Excluir o papel ${r.name}?`) &&
                        act.run(() => unwrap(client.DELETE("/admin/roles/{id}", { params: { path: { id: r.id } } })), reloadAll)
                      }
                    >
                      Excluir
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Permissões">
        <div className="mb-2">
          <FormDialog
            trigger="Nova permissão"
            title="Criar permissão"
            submitLabel="Criar"
            submit={() => unwrap(client.POST("/admin/apps/{id}/permissions", { ...params, body: { resource, action } }))}
            onDone={() => (setResource(""), setAction(""), perms.reload())}
          >
            <TextField
              label="Recurso"
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
            />
            <TextField
              label="Ação"
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </FormDialog>
        </div>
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
              {perms.data?.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.key}</TableCell>
                  <TableCell>{p.resource}</TableCell>
                  <TableCell>{p.action}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={act.busy}
                      onClick={() =>
                        confirm(`Excluir a permissão ${p.key}?`) &&
                        act.run(() => unwrap(client.DELETE("/admin/permissions/{id}", { params: { path: { id: p.id } } })), reloadAll)
                      }
                    >
                      Excluir
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Matriz de papéis × permissões">
        {roles.data && perms.data && roles.data.length > 0 && perms.data.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Papel</TableHead>
                {perms.data.map((p) => (
                  <TableHead key={p.id} className="font-mono">
                    {p.resource}:{p.action}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  {perms.data!.map((p) => (
                    <TableCell key={p.id}>
                      <Checkbox
                        aria-label={`${r.name} tem ${p.key}`}
                        checked={r.permissionIds.includes(p.id)}
                        disabled={act.busy}
                        onCheckedChange={(v) => setLink(r.id, p.id, v === true)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>Crie pelo menos um papel e uma permissão.</Empty>
        )}
      </Section>
    </>
  );
}
