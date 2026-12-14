import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, FormDialog, Loading, PageTitle, TextField, useAct, useLoad, when } from "../ui";

/** Native WebAuthn JSON helpers (Chrome 129+, Safari 18.4+, Firefox 119+); no client library. */
async function createPasskey(options: unknown) {
  const cred = (await navigator.credentials.create({
    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options as PublicKeyCredentialCreationOptionsJSON),
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("No passkey was created");
  return cred.toJSON();
}

export default function Security() {
  const passkeys = useLoad(() => unwrap(client.GET("/me/passkeys")), []);
  const act = useAct();
  const [label, setLabel] = useState("");
  const supported = typeof PublicKeyCredential !== "undefined" && "parseCreationOptionsFromJSON" in PublicKeyCredential;

  const add = async () => {
    const options = await unwrap(client.POST("/me/passkeys/options"));
    const response = await createPasskey(options);
    await unwrap(client.POST("/me/passkeys", { body: { response: response as never, label: label.trim() || "Passkey" } }));
    setLabel("");
  };
  const remove = (id: string, name: string) => {
    if (!confirm(`Remove the passkey "${name}"? You will no longer be able to sign in with it.`)) return;
    act.run(() => unwrap(client.DELETE("/me/passkeys/{id}", { params: { path: { id } } })), passkeys.reload);
  };

  return (
    <>
      <PageTitle>Security</PageTitle>
      <p className="mb-4 max-w-prose text-sm text-muted-foreground">
        Passkeys sign you in with your device's screen lock or a security key. Platform staff must use one. Adding or removing a passkey
        needs a session that was signed in with a passkey; you may be asked to confirm.
      </p>
      <ErrorBanner error={passkeys.error} />
      <ErrorBanner error={act.error} />
      {!supported ? (
        <p role="status" className="my-3 text-sm">
          This browser cannot create passkeys.
        </p>
      ) : (
        <FormDialog trigger="Add passkey" title="Add a passkey" submitLabel="Create passkey" submit={add} onDone={passkeys.reload}>
          <TextField label="Name" value={label} maxLength={64} placeholder="e.g. Work laptop" onChange={(e) => setLabel(e.target.value)} />
        </FormDialog>
      )}
      {passkeys.loading ? (
        <Loading what="passkeys" />
      ) : passkeys.data?.length === 0 ? (
        <Empty>No passkeys yet.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Added</TableHead>
              <TableHead>Last used</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {passkeys.data?.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="max-w-48 truncate">{p.label}</TableCell>
                <TableCell>
                  <Badge variant="outline">{p.deviceType === "multiDevice" ? "Synced" : "This device"}</Badge>
                </TableCell>
                <TableCell>{when(p.createdAt)}</TableCell>
                <TableCell>{p.lastUsedAt ? when(p.lastUsedAt) : "Never"}</TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={act.busy}
                    onClick={() => remove(p.id, p.label)}
                    aria-label={`Remove passkey ${p.label}`}
                  >
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
