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
      trigger="Edit"
      title="Edit application"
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
      <TextField label="Name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="Redirect URIs (one per line)">
        {(id) => <Textarea id={id} required maxLength={URI_LIST_MAX} value={redirects} onChange={(e) => setRedirects(e.target.value)} />}
      </Field>
      <Field label="Post-logout redirect URIs (one per line)">
        {(id) => <Textarea id={id} maxLength={URI_LIST_MAX} value={logout} onChange={(e) => setLogout(e.target.value)} />}
      </Field>
      <SwitchRow label="Require MFA" checked={mfa} onChange={setMfa} />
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
    if (!confirm("Rotate the client secret? The old secret stops working.")) return;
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
          ← Applications
        </a>
      </p>
      <ErrorBanner error={app.error} />
      {app.loading && <Loading what="application" />}
      {a && (
        <>
          <div className="flex items-center justify-between">
            <PageTitle>{a.name}</PageTitle>
            <div className="flex gap-2">
              <EditApp app={a} onDone={app.reload} />
              <Button onClick={rotate} disabled={act.busy || !a.confidential}>
                Rotate secret
              </Button>
            </div>
          </div>
          {secret && <Secret label="New client secret." value={secret} onDismiss={() => setSecret(undefined)} />}
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Slug</dt>
            <dd>{a.slug}</dd>
            <dt className="text-muted-foreground">Client ID</dt>
            <dd className="font-mono text-xs">{a.clientId}</dd>
            <dt className="text-muted-foreground">Type</dt>
            <dd>{a.confidential ? "confidential" : "public"}</dd>
            <dt className="text-muted-foreground">Require MFA</dt>
            <dd>{a.requireMfa ? "yes" : "no"}</dd>
            <dt className="text-muted-foreground">Redirect URIs</dt>
            <dd className="break-all">{a.redirectUris.join(", ")}</dd>
            <dt className="text-muted-foreground">Post-logout URIs</dt>
            <dd className="break-all">{a.postLogoutRedirectUris.join(", ") || "none"}</dd>
          </dl>
        </>
      )}
      <ErrorBanner error={act.error} />

      <Section title="Roles">
        <div className="mb-2">
          <FormDialog
            trigger="New role"
            title="Create role"
            submitLabel="Create"
            submit={() => unwrap(client.POST("/admin/apps/{id}/roles", { ...params, body: { name: roleName, delegable } }))}
            onDone={() => (setRoleName(""), roles.reload())}
          >
            <TextField
              label="Name"
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
            />
            <SwitchRow label="Delegable (org admins may assign)" checked={delegable} onChange={setDelegable} />
          </FormDialog>
        </div>
        <ErrorBanner error={roles.error} />
        {roles.loading ? (
          <Loading what="roles" />
        ) : roles.data?.length === 0 ? (
          <Empty>No roles.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Delegable</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.data?.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{r.delegable ? <Badge>delegable</Badge> : "no"}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={act.busy}
                      onClick={() =>
                        confirm(`Delete role ${r.name}?`) &&
                        act.run(() => unwrap(client.DELETE("/admin/roles/{id}", { params: { path: { id: r.id } } })), reloadAll)
                      }
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Permissions">
        <div className="mb-2">
          <FormDialog
            trigger="New permission"
            title="Create permission"
            submitLabel="Create"
            submit={() => unwrap(client.POST("/admin/apps/{id}/permissions", { ...params, body: { resource, action } }))}
            onDone={() => (setResource(""), setAction(""), perms.reload())}
          >
            <TextField
              label="Resource"
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
            />
            <TextField
              label="Action"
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
          <Loading what="permissions" />
        ) : perms.data?.length === 0 ? (
          <Empty>No permissions.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Key</TableHead>
                <TableHead>Resource</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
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
                        confirm(`Delete permission ${p.key}?`) &&
                        act.run(() => unwrap(client.DELETE("/admin/permissions/{id}", { params: { path: { id: p.id } } })), reloadAll)
                      }
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Role × permission matrix">
        {roles.data && perms.data && roles.data.length > 0 && perms.data.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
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
                        aria-label={`${r.name} has ${p.key}`}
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
          <Empty>Create at least one role and one permission.</Empty>
        )}
      </Section>
    </>
  );
}
