import { Trash2Icon } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { askConfirm } from "@/components/confirm-host";
import { RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { client, unwrap } from "../api";
import { Empty, ErrorBanner, FormDialog, Loading, PageHeader, Section, TextField, useAct, useLoad, when } from "../ui";

/** Native WebAuthn JSON helpers (Chrome 129+, Safari 18.4+, Firefox 119+); no client library. */
async function createPasskey(options: unknown) {
  const cred = (await navigator.credentials.create({
    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options as PublicKeyCredentialCreationOptionsJSON),
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("Nenhuma chave de acesso foi criada");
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
  const remove = async () => {
    if (!(await askConfirm("Remover o app autenticador? Os códigos dele deixam de funcionar nesta conta."))) return;
    act.run(() => unwrap(client.DELETE("/me/totp")), session.reload);
  };

  return (
    <Section
      title="App autenticador"
      description="Códigos de 6 dígitos de um app como Google Authenticator ou Microsoft Authenticator. Depois da senha, o código confirma que é você. Uma chave de acesso é mais forte: alguns aplicativos pedem uma."
    >
      <ErrorBanner error={session.error} />
      <ErrorBanner error={act.error} />
      {session.loading ? (
        <Loading what="app autenticador" shape="lines" />
      ) : session.data?.mfa.totp ? (
        <div className="flex items-center gap-3">
          <Badge variant="outline">Ativado</Badge>
          <Button size="sm" variant="ghost" disabled={act.busy} onClick={remove}>
            Remover
          </Button>
        </div>
      ) : setup ? (
        <form className="grid max-w-sm gap-3" onSubmit={confirmCode}>
          <p className="text-sm">Leia o QR code com o app ou digite a chave. Depois, informe o código que o app mostra.</p>
          <img src={`data:image/svg+xml;base64,${btoa(setup.qrSvg)}`} alt="QR code para o app autenticador" className="size-48 border" />
          <code className="text-sm break-all">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
          <TextField
            label="Código"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            onChange={(e) => setCode(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={act.busy}>
              Confirmar
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSetup(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button disabled={act.busy} onClick={start}>
          Configurar app autenticador
        </Button>
      )}
    </Section>
  );
}

/** A freshly generated set: the only time the codes are visible. */
const NewCodes = ({ codes }: { codes: string[] }) => (
  <>
    <p role="status" className="text-sm font-medium">
      Guarde estes códigos agora (num gerenciador de senhas ou impressos). Eles não aparecem de novo.
    </p>
    <ol className="list-decimal columns-2 pl-6 font-mono text-sm">
      {codes.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ol>
    <Button variant="outline" onClick={() => navigator.clipboard.writeText(codes.join("\n"))}>
      Copiar códigos
    </Button>
  </>
);

const CodesLeft = ({ n }: { n: number }) =>
  n ? (
    <p role="status" className="text-sm">
      {n} códigos restantes.
    </p>
  ) : (
    <p role="status" className="text-sm font-medium text-destructive">
      Você não tem códigos de recuperação. Gere agora.
    </p>
  );

/** Recovery codes: how many are left, and a new set shown once (the old set stops working). */
function RecoveryCodes() {
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const act = useAct();
  const [codes, setCodes] = useState<string[] | null>(null);
  const mfa = session.data?.mfa;
  const hasFactor = !!mfa && (mfa.passkeys > 0 || mfa.totp);

  const generate = async () => {
    if (mfa?.recoveryCodes && !(await askConfirm("Gerar novos códigos de recuperação? Os atuais deixam de funcionar.", { danger: true })))
      return;
    act.run(async () => setCodes((await unwrap(client.POST("/me/recovery-codes"))).codes), session.reload);
  };

  return (
    <Section
      title="Códigos de recuperação"
      description="Códigos de uso único para quando você perder sua chave de acesso ou seu app autenticador. Cada um permite entrar uma vez e trocar o fator perdido aqui."
    >
      <ErrorBanner error={session.error} />
      <ErrorBanner error={act.error} />
      {session.loading ? (
        <Loading what="códigos de recuperação" shape="lines" />
      ) : !hasFactor ? (
        <p className="text-sm">Configure primeiro uma chave de acesso ou um app autenticador.</p>
      ) : (
        <div className="grid max-w-md gap-3">
          {codes ? <NewCodes codes={codes} /> : <CodesLeft n={mfa?.recoveryCodes ?? 0} />}
          <Button disabled={act.busy} onClick={generate}>
            Gerar novos códigos
          </Button>
        </div>
      )}
    </Section>
  );
}

const GOOGLE_RESULT: Record<string, ["success" | "error", string]> = {
  linked: ["success", "Google conectado."],
  taken: ["error", "Essa conta do Google já está conectada a outra pessoa."],
  failed: ["error", "Não foi possível conectar o Google. Tente de novo."],
};
/** Back from Google: says how it ended, once (the address is cleaned, so a reload does not repeat it). */
function useGoogleResult() {
  useEffect(() => {
    const result = new URLSearchParams(location.search).get("google");
    if (result === null) return;
    history.replaceState(history.state, "", location.pathname);
    const known = Object.hasOwn(GOOGLE_RESULT, result) ? GOOGLE_RESULT[result] : undefined;
    if (known) notify(...known);
  }, []);
}

/** Sign-in with Google: connect or disconnect. Hidden when the server does not have it and nothing is connected. */
function Google() {
  useGoogleResult();
  const google = useLoad(() => unwrap(client.GET("/me/google")), []);
  const act = useAct();
  const connect = () => act.run(async () => location.assign((await unwrap(client.POST("/me/google"))).redirect));
  const disconnect = async () => {
    if (!(await askConfirm("Desconectar o Google? Você não vai mais conseguir entrar com ele."))) return;
    act.run(
      () => unwrap(client.DELETE("/me/google")),
      () => (notify("success", "Google desconectado."), google.reload()),
    );
  };
  const connected = google.data?.connected;
  if (google.data && !google.data.enabled && !connected) return null;
  return (
    <Section
      title="Google"
      description="Entre com a sua conta do Google no lugar da senha. Se você tem um segundo fator, ele continua sendo pedido."
    >
      <ErrorBanner error={google.error} />
      <ErrorBanner error={act.error} />
      {google.loading ? (
        <Loading what="conta do Google" shape="lines" />
      ) : connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="outline">Conectado</Badge>
          <span className="min-w-0 truncate text-sm">{connected.email}</span>
          <Button size="sm" variant="ghost" disabled={act.busy} onClick={disconnect}>
            Desconectar
          </Button>
        </div>
      ) : (
        google.data && (
          <Button disabled={act.busy} onClick={connect}>
            Conectar o Google
          </Button>
        )
      )}
    </Section>
  );
}

export default function Security() {
  const passkeys = useLoad(() => unwrap(client.GET("/me/passkeys")), []);
  const act = useAct();
  const paged = usePaged(passkeys.data);
  const [label, setLabel] = useState("");
  const supported = typeof PublicKeyCredential !== "undefined" && "parseCreationOptionsFromJSON" in PublicKeyCredential;

  const add = async () => {
    const options = await unwrap(client.POST("/me/passkeys/options"));
    const response = await createPasskey(options);
    await unwrap(client.POST("/me/passkeys", { body: { response: response as never, label: label.trim() || "Chave de acesso" } }));
    setLabel("");
  };
  const remove = async (id: string, name: string) => {
    if (!(await askConfirm(`Remover a chave de acesso "${name}"? Você não vai mais conseguir entrar com ela.`))) return;
    act.run(() => unwrap(client.DELETE("/me/passkeys/{id}", { params: { path: { id } } })), passkeys.reload);
  };

  return (
    <>
      <PageHeader
        title="Segurança"
        description="O que protege a sua conta: chaves de acesso, app autenticador e códigos de recuperação. A sua foto fica em Perfil."
      />
      <Section
        title="Chaves de acesso"
        description="Você entra usando o bloqueio de tela do dispositivo ou uma chave de segurança. A equipe da plataforma precisa de um segundo fator (uma chave de acesso ou um app autenticador). Para adicionar ou remover um fator, talvez peçamos para confirmar o seu fator mais forte."
        action={
          supported && (
            <FormDialog
              trigger="Adicionar chave de acesso"
              create
              title="Adicionar uma chave de acesso"
              submitLabel="Criar chave de acesso"
              submit={add}
              onDone={passkeys.reload}
            >
              <TextField
                label="Nome"
                name="label"
                value={label}
                maxLength={64}
                placeholder="ex.: Notebook do trabalho"
                onChange={(e) => setLabel(e.target.value)}
              />
            </FormDialog>
          )
        }
      >
        <ErrorBanner error={passkeys.error} />
        <ErrorBanner error={act.error} />
        {!supported && (
          <p role="status" className="mb-3 text-sm">
            Este navegador não consegue criar chaves de acesso.
          </p>
        )}
        {passkeys.loading ? (
          <Loading what="chaves de acesso" />
        ) : passkeys.data?.length === 0 ? (
          <Empty>Nenhuma chave de acesso ainda.</Empty>
        ) : (
          <>
            <TableToolbar pager={<Pager paged={paged} noun="chaves de acesso" />} />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Adicionada em</TableHead>
                  <TableHead>Último uso</TableHead>
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-48 truncate">{p.label}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{p.deviceType === "multiDevice" ? "Sincronizada" : "Este dispositivo"}</Badge>
                    </TableCell>
                    <TableCell>{when(p.createdAt)}</TableCell>
                    <TableCell>{p.lastUsedAt ? when(p.lastUsedAt) : "Nunca"}</TableCell>
                    <TableCell>
                      <RowActions
                        label={`Ações da chave de acesso ${p.label}`}
                        disabled={act.busy}
                        actions={[
                          {
                            label: "Remover",
                            icon: <Trash2Icon />,
                            danger: true,
                            onSelect: () => remove(p.id, p.label),
                          },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </Section>
      <AuthenticatorApp />
      <Google />
      <RecoveryCodes />
    </>
  );
}
