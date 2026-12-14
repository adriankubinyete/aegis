import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, FormDialog, Loading, PageTitle, Section, TextField, useAct, useLoad, when } from "../ui";

/** Native WebAuthn JSON helpers (Chrome 129+, Safari 18.4+, Firefox 119+); no client library. */
async function createPasskey(options: unknown) {
  const cred = (await navigator.credentials.create({
    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options as PublicKeyCredentialCreationOptionsJSON),
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("No passkey was created");
  return cred.toJSON();
}

/** Authenticator app (TOTP): set up with a QR code, confirmed by the first code; that code also upgrades this session. */
function AuthenticatorApp() {
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const act = useAct();
  const [setup, setSetup] = useState<{ qrSvg: string; secret: string } | null>(null);
  const [code, setCode] = useState("");

  const start = () => act.run(async () => setSetup(await unwrap(client.POST("/me/totp/setup"))));
  const confirmCode = (e: FormEvent) => {
    e.preventDefault();
    act.run(
      () => unwrap(client.POST("/auth/stepup/totp", { body: { code } })),
      () => (setSetup(null), setCode(""), session.reload()),
    );
  };
  const remove = () => {
    if (!confirm("Remove the authenticator app? Its codes will no longer work for this account.")) return;
    act.run(() => unwrap(client.DELETE("/me/totp")), session.reload);
  };

  return (
    <Section title="Authenticator app">
      <p className="mb-3 max-w-prose text-sm text-muted-foreground">
        6-digit codes from an app such as Google Authenticator or Microsoft Authenticator. After your password, the code confirms it is you.
        A passkey is stronger: some applications ask for one.
      </p>
      <ErrorBanner error={session.error} />
      <ErrorBanner error={act.error} />
      {session.loading ? (
        <Loading what="authenticator app" />
      ) : session.data?.mfa.totp ? (
        <div className="flex items-center gap-3">
          <Badge variant="outline">Enabled</Badge>
          <Button size="sm" variant="ghost" disabled={act.busy} onClick={remove}>
            Remove
          </Button>
        </div>
      ) : setup ? (
        <form className="grid max-w-sm gap-3" onSubmit={confirmCode}>
          <p className="text-sm">Scan the QR code with the app, or type the key. Then enter the code the app shows.</p>
          <img src={`data:image/svg+xml;base64,${btoa(setup.qrSvg)}`} alt="QR code for the authenticator app" className="size-48 border" />
          <code className="text-sm break-all">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
          <TextField
            label="Code"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            onChange={(e) => setCode(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={act.busy}>
              Confirm
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSetup(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button disabled={act.busy} onClick={start}>
          Set up authenticator app
        </Button>
      )}
    </Section>
  );
}

/** A freshly generated set: the only time the codes are visible. */
const NewCodes = ({ codes }: { codes: string[] }) => (
  <>
    <p role="status" className="text-sm font-medium">
      Save these codes now (password manager or printed). They are not shown again.
    </p>
    <ol className="list-decimal columns-2 pl-6 font-mono text-sm">
      {codes.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ol>
    <Button variant="outline" onClick={() => navigator.clipboard.writeText(codes.join("\n"))}>
      Copy codes
    </Button>
  </>
);

const CodesLeft = ({ n }: { n: number }) =>
  n ? (
    <p role="status" className="text-sm">
      {n} codes left.
    </p>
  ) : (
    <p role="status" className="text-sm font-medium text-destructive">
      You have no recovery codes. Generate them now.
    </p>
  );

/** Recovery codes: how many are left, and a new set shown once (the old set stops working). */
function RecoveryCodes() {
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const act = useAct();
  const [codes, setCodes] = useState<string[] | null>(null);
  const mfa = session.data?.mfa;
  const hasFactor = !!mfa && (mfa.passkeys > 0 || mfa.totp);

  const generate = () => {
    if (mfa?.recoveryCodes && !confirm("Generate new recovery codes? The current ones stop working.")) return;
    act.run(async () => setCodes((await unwrap(client.POST("/me/recovery-codes"))).codes), session.reload);
  };

  return (
    <Section title="Recovery codes">
      <p className="mb-3 max-w-prose text-sm text-muted-foreground">
        Single-use codes for when you lose your passkey or authenticator app. Each one signs you in once and lets you replace the lost
        factor here.
      </p>
      <ErrorBanner error={session.error} />
      <ErrorBanner error={act.error} />
      {session.loading ? (
        <Loading what="recovery codes" />
      ) : !hasFactor ? (
        <p className="text-sm">Set up a passkey or an authenticator app first.</p>
      ) : (
        <div className="grid max-w-md gap-3">
          {codes ? <NewCodes codes={codes} /> : <CodesLeft n={mfa?.recoveryCodes ?? 0} />}
          <Button disabled={act.busy} onClick={generate}>
            Generate new codes
          </Button>
        </div>
      )}
    </Section>
  );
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
        Passkeys sign you in with your device's screen lock or a security key. Platform staff need a second factor: a passkey or an
        authenticator app. Adding or removing a factor needs a session that proved your strongest one; you may be asked to confirm.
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
      <AuthenticatorApp />
      <RecoveryCodes />
    </>
  );
}
