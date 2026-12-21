import { LifeBuoyIcon, PlusIcon, SmartphoneIcon, UserRoundKeyIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { askConfirm } from "@/components/confirm-host";
import { GoogleLogo } from "@/components/google-logo";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import type { Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import { plural } from "@/lib/chart";
import { client, type Res, unwrap } from "../api";
import { authUrl, returnPath } from "../config";
import { href } from "../layout/nav";
import { ActionError, ErrorBanner, Loading, PageHeader, useAct, useLoad, when } from "../ui";

/** A new way to sign in is added on the sign-in address: a passkey belongs to it, and so does the cookie it changes. */
const addUrl = (factor: "passkey" | "totp" | "google") =>
  authUrl(`/login/add/${factor}?return_to=${encodeURIComponent(returnPath(href("security")))}`);

type Mfa = Res<"/admin/session", "get">["mfa"];
/** `mfa` is the account's; `reload` reads it again after a change */
type MethodProps = { mfa: Mfa; reload: () => void };

type Passkey = Res<"/me/passkeys", "get">[number];
const passkeyHint = (p: Passkey) =>
  [
    p.deviceType === "multiDevice" ? "Sincronizada" : "Só neste dispositivo",
    p.lastUsedAt ? `usada em ${when(p.lastUsedAt)}` : "nunca usada",
    `adicionada em ${when(p.createdAt)}`,
  ].join(" · ");

function Passkeys({ mfa, reload }: MethodProps) {
  const passkeys = useLoad(() => unwrap(client.GET("/me/passkeys")), []);
  const act = useAct();
  const changed = () => (passkeys.reload(), reload());
  const remove = async (p: Passkey) => {
    if (!(await askConfirm(`Remover a chave de acesso "${p.label}"? Você não vai mais conseguir entrar com ela.`))) return;
    act.run(() => unwrap(client.DELETE("/me/passkeys/{id}", { params: { path: { id: p.id } } })), changed);
  };
  const n = passkeys.data?.length ?? mfa.passkeys;
  const [open, setOpen] = useState(false);
  const add = (
    <Button variant="outline" size="sm" asChild>
      <a href={addUrl("passkey")}>
        <PlusIcon />
        Adicionar
      </a>
    </Button>
  );
  const row = { icon: <UserRoundKeyIcon />, title: "Chaves de acesso" };
  // nothing to open: the action is on the row itself
  if (!n)
    return (
      <>
        <SettingsRow {...row} tone="neutral" hint="Nenhuma. É a proteção mais forte, e alguns aplicativos pedem uma." action={add} />
        <ActionError error={act.error} />
      </>
    );
  return (
    <>
      <SettingsRow {...row} tone="success" hint={plural(n, "cadastrada", "cadastradas")} open={open} onToggle={() => setOpen(!open)} />
      <ActionError error={act.error} />
      {open && (
        <>
          {passkeys.error && !passkeys.data ? (
            <li className="p-4">
              <ErrorBanner error={passkeys.error} onRetry={passkeys.reload} />
            </li>
          ) : null}
          {passkeys.data?.map((p) => (
            <SettingsRow
              key={p.id}
              sub
              title={p.label}
              hint={passkeyHint(p)}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  disabled={act.busy}
                  aria-label={`Remover a chave de acesso ${p.label}`}
                  onClick={() => remove(p)}
                >
                  Remover
                </Button>
              }
            />
          ))}
          <SettingsRow sub title="Nova chave" hint="O bloqueio de tela do dispositivo ou uma chave de segurança." action={add} />
        </>
      )}
    </>
  );
}

/** Authenticator app (TOTP). */
function AuthenticatorApp({ mfa, reload }: MethodProps) {
  const act = useAct();
  const remove = async () => {
    if (!(await askConfirm("Remover o app autenticador? Os códigos dele deixam de funcionar nesta conta."))) return;
    act.run(() => unwrap(client.DELETE("/me/totp")), reload);
  };
  return (
    <>
      <SettingsRow
        icon={<SmartphoneIcon />}
        title="App autenticador"
        tone={mfa.totp ? "success" : "neutral"}
        hint={mfa.totp ? "Ligado" : "Desligado. Um código de 6 dígitos depois da senha."}
        action={
          mfa.totp ? (
            <Button variant="outline" size="sm" disabled={act.busy} aria-label="Remover o app autenticador" onClick={remove}>
              Remover
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <a href={addUrl("totp")}>
                <PlusIcon />
                Configurar
              </a>
            </Button>
          )
        }
      />
      <ActionError error={act.error} />
    </>
  );
}

/** A freshly generated set: the only time the codes are visible. */
const NewCodes = ({ codes }: { codes: string[] }) => (
  <li className="animate-enter px-4 pb-4 sm:pl-16">
    <div className="grid max-w-md gap-3">
      <p role="status" className="text-sm font-medium">
        Guarde estes códigos agora (num gerenciador de senhas ou impressos). Eles não aparecem de novo.
      </p>
      <ol className="list-decimal columns-2 pl-6 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div>
        <Button
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(codes.join("\n")).then(
              () => notify("success", "Códigos copiados."),
              () => notify("warning", "Não foi possível copiar.", { description: "Selecione os códigos e copie com Ctrl C." }),
            )
          }
        >
          Copiar códigos
        </Button>
      </div>
    </div>
  </li>
);

function codesStatus(mfa: Mfa, hasFactor: boolean): { tone: Tone; label: string } {
  if (!hasFactor) return { tone: "neutral", label: "Configure antes uma chave de acesso ou um app autenticador." };
  const n = mfa.recoveryCodes;
  if (n === 0) return { tone: "error", label: "Nenhum" };
  return { tone: n <= 3 ? "warning" : "success", label: plural(n, "restante", "restantes") };
}
/** Recovery codes: how many are left, and a new set shown once (the old set stops working). */
function RecoveryCodes({ mfa, reload }: MethodProps) {
  const act = useAct();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const hasFactor = mfa.passkeys > 0 || mfa.totp;
  const generate = async () => {
    if (mfa.recoveryCodes && !(await askConfirm("Gerar novos códigos de recuperação? Os atuais deixam de funcionar.", { danger: true })))
      return;
    act.run(async () => setCodes((await unwrap(client.POST("/me/recovery-codes"))).codes), reload);
  };
  const status = codesStatus(mfa, hasFactor);
  const row = { icon: <LifeBuoyIcon />, title: "Códigos de recuperação", tone: status.tone, hint: status.label };
  if (!hasFactor) return <SettingsRow {...row} />;
  return (
    <>
      <SettingsRow {...row} open={open} onToggle={() => setOpen(!open)} />
      <ActionError error={act.error} />
      {open && (
        <SettingsRow
          sub
          title="Gerar novos códigos"
          hint="Para quando você perder a chave de acesso ou o app autenticador. Cada código vale uma vez, e os atuais deixam de funcionar."
          action={
            <Button variant="outline" size="sm" disabled={act.busy} aria-label="Gerar novos códigos" onClick={generate}>
              Gerar
            </Button>
          }
        />
      )}
      {/* stays when the row closes: the codes do not show again */}
      {codes && <NewCodes codes={codes} />}
    </>
  );
}

/** how a trip to the sign-in address ended: `?done=` (a factor added) or `?google=` */
const RESULT: Record<string, ["success" | "error", string]> = {
  "done:passkey": ["success", "Chave de acesso criada."],
  "done:totp": ["success", "App autenticador ligado."],
  "google:linked": ["success", "Google conectado."],
  "google:taken": ["error", "Essa conta do Google já está conectada a outra pessoa."],
  "google:failed": ["error", "Não foi possível conectar o Google. Tente de novo."],
};
/** Says how it ended, once (the address is cleaned, so a reload does not repeat it). */
function useResult() {
  useEffect(() => {
    const [first] = new URLSearchParams(location.search);
    if (!first) return;
    history.replaceState(history.state, "", location.pathname);
    const key = first.join(":");
    const known = Object.hasOwn(RESULT, key) ? RESULT[key] : undefined;
    if (known) notify(...known);
  }, []);
}

/** Sign-in with Google: connect or disconnect. Hidden when the server does not have it and nothing is connected. */
function Google() {
  const google = useLoad(() => unwrap(client.GET("/me/google")), []);
  const act = useAct();
  const disconnect = async () => {
    if (!(await askConfirm("Desconectar o Google? Você não vai mais conseguir entrar com ele."))) return;
    act.run(
      () => unwrap(client.DELETE("/me/google")),
      () => (notify("success", "Google desconectado."), google.reload()),
    );
  };
  if (!google.data)
    return google.error ? (
      <li className="p-4">
        <ErrorBanner error={google.error} onRetry={google.reload} />
      </li>
    ) : null;
  const { connected, enabled } = google.data;
  if (!enabled && !connected) return null;
  return (
    <>
      <SettingsRow
        icon={<GoogleLogo />}
        title="Google"
        tone={connected ? "success" : "neutral"}
        hint={connected ? `Conectado: ${connected.email}` : "Desconectado. Entre com a sua conta do Google no lugar da senha."}
        action={
          connected ? (
            <Button variant="outline" size="sm" disabled={act.busy} aria-label="Desconectar o Google" onClick={disconnect}>
              Desconectar
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <a href={addUrl("google")} aria-label="Conectar o Google">
                Conectar
              </a>
            </Button>
          )
        }
      />
      <ActionError error={act.error} />
    </>
  );
}

export default function Security() {
  useResult();
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const mfa = session.data?.mfa;
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="px-4">
        <PageHeader title="Segurança" />
      </div>
      {!mfa ? (
        session.loading ? (
          <Loading what="segurança" />
        ) : (
          <ErrorBanner error={session.error} onRetry={session.reload} />
        )
      ) : (
        <>
          <SettingsGroup title="Formas de entrar" description="Como você acessa a sua conta.">
            <Passkeys mfa={mfa} reload={session.reload} />
            <Google />
          </SettingsGroup>
          <SettingsGroup
            title="Segundo fator e recuperação"
            description="Para confirmar que é você, ou voltar se perder o acesso. A chave de acesso também vale como segundo fator."
          >
            <AuthenticatorApp mfa={mfa} reload={session.reload} />
            <RecoveryCodes mfa={mfa} reload={session.reload} />
          </SettingsGroup>
        </>
      )}
    </div>
  );
}
