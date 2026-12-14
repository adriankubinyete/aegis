import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { client, unwrap } from "../api";
import {
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  Loading,
  lines,
  PageTitle,
  Secret,
  SwitchRow,
  TextField,
  URI_LIST_MAX,
  useLoad,
} from "../ui";

export default function Apps() {
  const apps = useLoad(() => unwrap(client.GET("/admin/apps")), []);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [confidential, setConfidential] = useState(false);
  const [redirects, setRedirects] = useState("");
  const [logout, setLogout] = useState("");
  const [mfa, setMfa] = useState(false);
  const [secret, setSecret] = useState<string>();

  return (
    <>
      <div className="flex items-center justify-between">
        <PageTitle>Applications</PageTitle>
        <FormDialog
          trigger="New application"
          title="Create application"
          submitLabel="Create"
          submit={async () => {
            const a = await unwrap(
              client.POST("/admin/apps", {
                body: { slug, name, confidential, redirectUris: lines(redirects), postLogoutRedirectUris: lines(logout), requireMfa: mfa },
              }),
            );
            setSecret(a.clientSecret ?? undefined);
          }}
          onDone={() => (setSlug(""), setName(""), setRedirects(""), setLogout(""), apps.reload())}
        >
          <TextField
            label="Slug"
            required
            maxLength={64}
            pattern="[a-z][a-z0-9_\-]*"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <TextField label="Name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <Field label="Redirect URIs (one per line)">
            {(id) => (
              <Textarea id={id} required maxLength={URI_LIST_MAX} value={redirects} onChange={(e) => setRedirects(e.target.value)} />
            )}
          </Field>
          <Field label="Post-logout redirect URIs (one per line)">
            {(id) => <Textarea id={id} maxLength={URI_LIST_MAX} value={logout} onChange={(e) => setLogout(e.target.value)} />}
          </Field>
          <SwitchRow label="Confidential client (has a secret)" checked={confidential} onChange={setConfidential} />
          <SwitchRow label="Require MFA" checked={mfa} onChange={setMfa} />
        </FormDialog>
      </div>
      {secret && <Secret label="Client secret." value={secret} onDismiss={() => setSecret(undefined)} />}
      <ErrorBanner error={apps.error} />
      {apps.loading ? (
        <Loading what="applications" />
      ) : apps.data?.length === 0 ? (
        <Empty>No applications.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Slug</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Client ID</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Require MFA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {apps.data?.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <a className="text-link underline" href={`#/apps/${a.id}`}>
                    {a.slug}
                  </a>
                </TableCell>
                <TableCell>{a.name}</TableCell>
                <TableCell className="font-mono text-xs">{a.clientId}</TableCell>
                <TableCell>
                  <Badge>{a.confidential ? "confidential" : "public"}</Badge>
                </TableCell>
                <TableCell>{a.requireMfa ? "yes" : "no"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
