import { Fragment, useState } from "react";
import { client, unwrap, type Res } from "../api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Check, Empty, ErrorBanner, FormDialog, Loading, PageTitle, Section, SwitchRow, TextField, useAct, useLoad, when } from "../ui";

type Role = Res<"/admin/apps/{id}/roles", "get">[number];
type Member = Res<"/admin/orgs/{id}/members", "get">[number];
type OrgRole = Member["orgRole"];
const ORG_ROLES: OrgRole[] = ["OWNER", "ADMIN", "MEMBER"];
type RolesByApp = Record<string, Role[]>;

function EditName({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const [v, setV] = useState(name);
  return (
    <FormDialog trigger="Edit name" title="Edit organization" submit={() => unwrap(client.PATCH("/admin/orgs/{id}", { params: { path: { id } }, body: { name: v } }))} onDone={onDone}>
      <TextField label="Name" required maxLength={120} value={v} onChange={(e) => setV(e.target.value)} />
    </FormDialog>
  );
}

function AppRoles({ orgId, member, appId, appName, roles, current, onSaved }: { orgId: string; member: Member; appId: string; appName: string; roles: Role[]; current: string[]; onSaved: () => void }) {
  const [sel, setSel] = useState(new Set(current));
  const act = useAct();
  const save = () =>
    act.run(
      () => unwrap(client.PUT("/admin/orgs/{id}/members/{memberId}/apps/{appId}", { params: { path: { id: orgId, memberId: member.id, appId } }, body: { roleIds: [...sel] } })),
      onSaved,
    );
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 font-medium">{appName}</legend>
      <ErrorBanner error={act.error} />
      {roles.length === 0 ? <Empty>This application has no roles.</Empty> : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {roles.map((r) => <Check key={r.id} label={r.name} checked={sel.has(r.id)} onChange={(v) => toggle(r.id, v)} />)}
        </div>
      )}
      <Button size="sm" className="mt-2" onClick={save} disabled={act.busy}>Save access</Button>
    </fieldset>
  );
}

function MemberAccess({ orgId, member, appIds, appName, roles }: { orgId: string; member: Member; appIds: string[]; appName: (id: string) => string; roles: RolesByApp }) {
  const cur = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/members/{memberId}/apps", { params: { path: { id: orgId, memberId: member.id } } })), [orgId, member.id]);
  if (cur.loading) return <Loading what="access" />;
  if (cur.error) return <ErrorBanner error={cur.error} />;
  if (appIds.length === 0) return <Empty>The organization is not entitled to any application.</Empty>;
  return (
    <>
      {appIds.map((a) => (
        <AppRoles key={a} orgId={orgId} member={member} appId={a} appName={appName(a)} roles={roles[a] ?? []} current={cur.data?.find((x) => x.applicationId === a)?.roleIds ?? []} onSaved={cur.reload} />
      ))}
    </>
  );
}

function Invite({ orgId, appIds, appName, roles, onDone }: { orgId: string; appIds: string[]; appName: (id: string) => string; roles: RolesByApp; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [orgRole, setOrgRole] = useState<OrgRole>("MEMBER");
  const [sel, setSel] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  return (
    <FormDialog
      trigger="Invite member"
      title="Invite member"
      submitLabel="Send invitation"
      submit={async () => {
        // The response carries a one-time token; the UI deliberately does not display it.
        await unwrap(client.POST("/admin/orgs/{id}/invitations", { params: { path: { id: orgId } }, body: { email, orgRole, roleIds: sel } }));
        setSent(true);
      }}
      onDone={() => (setEmail(""), setSel([]), onDone())}
    >
      <TextField label="Email" type="email" required maxLength={254} value={email} onChange={(e) => (setSent(false), setEmail(e.target.value))} />
      <div className="grid gap-1">
        <label htmlFor="inv-role" className="text-xs font-medium text-muted-foreground">Organization role</label>
        <select id="inv-role" className="h-8 rounded-md border bg-background px-2" value={orgRole} onChange={(e) => setOrgRole(e.target.value as OrgRole)}>
          {ORG_ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      {appIds.map((a) => (
        <fieldset key={a}>
          <legend className="mb-1 text-xs font-medium text-muted-foreground">{appName(a)} roles</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(roles[a] ?? []).map((r) => <Check key={r.id} label={r.name} checked={sel.includes(r.id)} onChange={(v) => setSel((s) => (v ? [...s, r.id] : s.filter((x) => x !== r.id)))} />)}
          </div>
        </fieldset>
      ))}
      {sent && <p role="status">Invitation sent</p>}
    </FormDialog>
  );
}

export default function OrgDetail({ id }: { id: string }) {
  const p = { params: { path: { id } } };
  const org = useLoad(() => unwrap(client.GET("/admin/orgs/{id}", p)), [id]);
  const members = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/members", p)), [id]);
  const entitled = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/apps", p)), [id]);
  const invites = useLoad(() => unwrap(client.GET("/admin/orgs/{id}/invitations", p)), [id]);
  const apps = useLoad(() => unwrap(client.GET("/admin/apps")), []); // 403 for non-staff: fall back to ids
  const act = useAct();
  const [openMember, setOpenMember] = useState<string>();

  const appIds = entitled.data ?? [];
  const names = new Map(apps.data?.map((a) => [a.id, a.name]));
  const appName = (a: string) => names.get(a) ?? a;
  const roles = useLoad(async (): Promise<RolesByApp> => {
    const all = await Promise.all(appIds.map((a) => unwrap(client.GET("/admin/apps/{id}/roles", { params: { path: { id: a } } }))));
    return Object.fromEntries(appIds.map((a, i) => [a, all[i] ?? []]));
  }, [appIds.join(",")]);

  const o = org.data;
  const suspended = o?.status === "SUSPENDED";
  const mp = (memberId: string) => ({ params: { path: { id, memberId } } });

  return (
    <>
      <p><a className="underline" href="#/orgs">← Organizations</a></p>
      <ErrorBanner error={org.error} />
      <ErrorBanner error={act.error} />
      {org.loading && <Loading what="organization" />}
      {o && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PageTitle>{o.name} <Badge variant={suspended ? "destructive" : "outline"}>{o.status}</Badge></PageTitle>
            <div className="flex gap-2">
              <EditName id={id} name={o.name} onDone={org.reload} />
              <Button
                disabled={act.busy}
                onClick={() => act.run(() => unwrap(suspended ? client.POST("/admin/orgs/{id}/unsuspend", p) : client.POST("/admin/orgs/{id}/suspend", p)), org.reload)}
              >
                {suspended ? "Unsuspend" : "Suspend"}
              </Button>
            </div>
          </div>
          <dl className="mb-3 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Slug</dt><dd>{o.slug}</dd>
            <dt className="text-muted-foreground">Kind</dt><dd>{o.kind}</dd>
            <dt className="text-muted-foreground">Created</dt><dd>{when(o.createdAt)}</dd>
          </dl>
          <SwitchRow
            label="Require MFA (passkey) for every member"
            checked={o.requireMfa}
            disabled={act.busy}
            onChange={(v) => act.run(() => unwrap(client.PATCH("/admin/orgs/{id}", { ...p, body: { requireMfa: v } })), org.reload)}
          />
        </>
      )}

      <Section title="Members">
        <ErrorBanner error={members.error} />
        <ErrorBanner error={roles.error} />
        {members.loading ? <Loading what="members" /> : members.data?.length === 0 ? <Empty>No members.</Empty> : (
          <Table>
            <TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {members.data?.map((m) => (
                <Fragment key={m.id}>
                  <TableRow>
                    <TableCell>{m.email}</TableCell>
                    <TableCell>{m.name}</TableCell>
                    <TableCell>
                      <select
                        aria-label={`Role of ${m.email}`}
                        className="h-7 rounded-md border bg-background px-1"
                        value={m.orgRole}
                        disabled={act.busy}
                        onChange={(e) => act.run(() => unwrap(client.PATCH("/admin/orgs/{id}/members/{memberId}", { ...mp(m.id), body: { orgRole: e.target.value as OrgRole } })), members.reload)}
                      >
                        {ORG_ROLES.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </TableCell>
                    <TableCell><Badge variant={m.status === "ACTIVE" ? "outline" : "destructive"}>{m.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Button size="sm" variant="ghost" aria-expanded={openMember === m.id} onClick={() => setOpenMember(openMember === m.id ? undefined : m.id)}>Access</Button>
                      <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => act.run(() => unwrap(m.status === "ACTIVE" ? client.POST("/admin/orgs/{id}/members/{memberId}/suspend", mp(m.id)) : client.POST("/admin/orgs/{id}/members/{memberId}/unsuspend", mp(m.id))), members.reload)}>
                        {m.status === "ACTIVE" ? "Suspend" : "Unsuspend"}
                      </Button>
                      <Button size="sm" variant="destructive" disabled={act.busy} onClick={() => confirm(`Remove ${m.email}?`) && act.run(() => unwrap(client.DELETE("/admin/orgs/{id}/members/{memberId}", mp(m.id))), members.reload)}>Remove</Button>
                    </TableCell>
                  </TableRow>
                  {openMember === m.id && (
                    <TableRow>
                      <TableCell colSpan={5} className="bg-muted">
                        <MemberAccess orgId={id} member={m} appIds={appIds} appName={appName} roles={roles.data ?? {}} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Invitations">
        <div className="mb-2"><Invite orgId={id} appIds={appIds} appName={appName} roles={roles.data ?? {}} onDone={invites.reload} /></div>
        <ErrorBanner error={invites.error} />
        {invites.loading ? <Loading what="invitations" /> : invites.data?.length === 0 ? <Empty>No invitations.</Empty> : (
          <Table>
            <TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Expires</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {invites.data?.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{i.email}</TableCell>
                  <TableCell>{i.orgRole}</TableCell>
                  <TableCell>{when(i.expiresAt)}</TableCell>
                  <TableCell><Badge>{i.acceptedAt ? "accepted" : "pending"}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Application entitlements">
        <ErrorBanner error={entitled.error} />
        {apps.error ? <p className="mb-2 text-muted-foreground">Application names are unavailable for your account; showing ids.</p> : null}
        {entitled.loading || (apps.loading && !apps.data) ? <Loading what="entitlements" /> : (
          <div className="grid gap-2">
            {/* Staff: every app is toggleable. Otherwise only the entitled ids (names unknown). */}
            {(apps.data ? apps.data.map((a) => a.id) : appIds).map((a) => (
              <SwitchRow
                key={a}
                label={appName(a)}
                checked={appIds.includes(a)}
                disabled={act.busy}
                onChange={(v) => act.run(() => unwrap(v ? client.PUT("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a } } }) : client.DELETE("/admin/orgs/{id}/apps/{appId}", { params: { path: { id, appId: a } } })), entitled.reload)}
              />
            ))}
            {appIds.length === 0 && !apps.data && <Empty>No entitlements.</Empty>}
          </div>
        )}
      </Section>
    </>
  );
}
