import { LifeBuoyIcon, PlusIcon, SmartphoneIcon, Trash2Icon, UserRoundKeyIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { askConfirm } from "@/components/confirm-host";
import { GoogleLogo } from "@/components/google-logo";
import { RowActions } from "@/components/row-actions";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardClass, cardListClass, cardRowClass } from "@/components/ui/card";
import { notify } from "@/components/ui/sonner";
import { plural } from "@/lib/chart";
import { cn } from "@/lib/utils";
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

/** One way to sign in or to recover the account: its symbol, where it stands, the action, and details below. */
function Method({
  icon,
  title,
  status,
  text,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  status: { tone: Tone; label: string };
  text: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={cardClass}>
      <div className="grid gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-foreground/9 text-muted-foreground [&_svg]:size-5">
            {icon}
          </span>
          <div className="flex min-w-40 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-sm font-semibold">{title}</h2>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          {action}
        </div>
        <p className="text-sm text-pretty text-muted-foreground">{text}</p>
      </div>
      {children}
    </section>
  );
}
/** what opens under a method: a form, the new codes */
const Details = ({ children }: { children: ReactNode }) => <div className="animate-enter border-t p-4">{children}</div>;

type Passkey = Res<"/me/passkeys", "get">[number];
function PasskeyRow({ p, busy, onRemove }: { p: Passkey; busy: boolean; onRemove: () => void }) {
  return (
    <li className={cn("flex items-center gap-4", cardRowClass)}>
      <span className="grid w-10 shrink-0 place-items-center text-muted-foreground">
        <UserRoundKeyIcon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="min-w-0 truncate font-medium">{p.label}</span>
          <Badge dot={false}>{p.deviceType === "multiDevice" ? "Sincronizada" : "Só neste dispositivo"}</Badge>
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-4 text-xs text-muted-foreground tabular-nums">
          <span>{p.lastUsedAt ? `Usada em ${when(p.lastUsedAt)}` : "Nunca usada"}</span>
          <span>Adicionada em {when(p.createdAt)}</span>
        </span>
      </span>
      <RowActions
        label={`Ações da chave de acesso ${p.label}`}
        disabled={busy}
        actions={[{ label: "Remover", icon: <Trash2Icon />, danger: true, onSelect: onRemove }]}
      />
    </li>
  );
}

function Passkeys({ mfa, reload }: MethodProps) {
  const passkeys = useLoad(() => unwrap(client.GET("/me/passkeys")), []);
  const act = useAct();
  const changed = () => (passkeys.reload(), reload());
  const remove = async (p: Passkey) => {
    if (!(await askConfirm(`Remover a chave de acesso "${p.label}"? Você não vai mais conseguir entrar com ela.`))) return;
    act.run(() => unwrap(client.DELETE("/me/passkeys/{id}", { params: { path: { id: p.id } } })), changed);
  };
  const n = passkeys.data?.length ?? mfa.passkeys;
  return (
    <Method
      icon={<UserRoundKeyIcon />}
      title="Chaves de acesso"
      status={n ? { tone: "success", label: plural(n, "cadastrada", "cadastradas") } : { tone: "neutral", label: "Nenhuma" }}
      text="Entre com o bloqueio de tela do dispositivo ou com uma chave de segurança. É a proteção mais forte, e alguns aplicativos pedem uma."
      action={
        <Button variant="outline" asChild>
          <a href={addUrl("passkey")}>
            <PlusIcon />
            Adicionar chave
          </a>
        </Button>
      }
    >
      <ErrorBanner error={passkeys.error} onRetry={passkeys.reload} />
      <ActionError error={act.error} />
      {!!passkeys.data?.length && (
        <ul className={cn(cardListClass, "animate-enter border-t")}>
          {passkeys.data.map((p) => (
            <PasskeyRow key={p.id} p={p} busy={act.busy} onRemove={() => remove(p)} />
          ))}
        </ul>
      )}
    </Method>
  );
}

/** Authenticator app (TOTP). */
function AuthenticatorApp({ mfa, reload }: MethodProps) {
  const act = useAct();
  const remove = async () => {
    if (!(await askConfirm("Remover o app autenticador? Os códigos dele deixam de funcionar nesta conta."))) return;
    act.run(() => unwrap(client.DELETE("/me/totp")), reload);
  };
  const button = mfa.totp ? (
    <Button variant="outline" disabled={act.busy} onClick={remove}>
      Remover
    </Button>
  ) : (
    <Button variant="outline" asChild>
      <a href={addUrl("totp")}>
        <PlusIcon />
        Configurar
      </a>
    </Button>
  );
  return (
    <Method
      icon={<SmartphoneIcon />}
      title="App autenticador"
      status={mfa.totp ? { tone: "success", label: "Ligado" } : { tone: "neutral", label: "Desligado" }}
      text="Um código de 6 dígitos depois da senha, de um app como o Google Authenticator ou o Microsoft Authenticator."
      action={button}
    >
      <ActionError error={act.error} />
    </Method>
  );
}

/** A freshly generated set: the only time the codes are visible. */
const NewCodes = ({ codes }: { codes: string[] }) => (
  <Details>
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
  </Details>
);

function codesStatus(mfa: Mfa, hasFactor: boolean): { tone: Tone; label: string } {
  if (!hasFactor) return { tone: "neutral", label: "Indisponível" };
  const n = mfa.recoveryCodes;
  if (n === 0) return { tone: "error", label: "Nenhum" };
  return { tone: n <= 3 ? "warning" : "success", label: plural(n, "restante", "restantes") };
}
/** Recovery codes: how many are left, and a new set shown once (the old set stops working). */
function RecoveryCodes({ mfa, reload }: MethodProps) {
  const act = useAct();
  const [codes, setCodes] = useState<string[] | null>(null);
  const hasFactor = mfa.passkeys > 0 || mfa.totp;
  const generate = async () => {
    if (mfa.recoveryCodes && !(await askConfirm("Gerar novos códigos de recuperação? Os atuais deixam de funcionar.", { danger: true })))
      return;
    act.run(async () => setCodes((await unwrap(client.POST("/me/recovery-codes"))).codes), reload);
  };
  return (
    <Method
      icon={<LifeBuoyIcon />}
      title="Códigos de recuperação"
      status={codesStatus(mfa, hasFactor)}
      text={
        hasFactor
          ? "Para quando você perder a chave de acesso ou o app autenticador. Cada código vale uma vez."
          : "Configure antes uma chave de acesso ou um app autenticador."
      }
      action={
        hasFactor && (
          <Button variant="outline" disabled={act.busy} onClick={generate}>
            Gerar novos códigos
          </Button>
        )
      }
    >
      <ActionError error={act.error} />
      {codes && <NewCodes codes={codes} />}
    </Method>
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
  if (!google.data) return <ErrorBanner error={google.error} onRetry={google.reload} />;
  const { connected, enabled } = google.data;
  if (!enabled && !connected) return null;
  return (
    <Method
      icon={<GoogleLogo />}
      title="Google"
      status={connected ? { tone: "success", label: "Conectado" } : { tone: "neutral", label: "Desconectado" }}
      text={
        connected
          ? `Você pode entrar com ${connected.email} no lugar da senha. O segundo fator continua sendo pedido.`
          : "Entre com a sua conta do Google no lugar da senha. O segundo fator continua sendo pedido."
      }
      action={
        connected ? (
          <Button variant="outline" disabled={act.busy} onClick={disconnect}>
            Desconectar
          </Button>
        ) : (
          <Button variant="outline" asChild>
            <a href={addUrl("google")}>Conectar</a>
          </Button>
        )
      }
    >
      <ActionError error={act.error} />
    </Method>
  );
}

export default function Security() {
  useResult();
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const mfa = session.data?.mfa;
  return (
    <>
      <PageHeader title="Segurança" description="Como você entra na sua conta e como a recupera se perder o acesso." />
      {!mfa ? (
        session.loading ? (
          <Loading what="segurança" />
        ) : (
          <ErrorBanner error={session.error} onRetry={session.reload} />
        )
      ) : (
        // two columns that grow on their own: a long list of keys or the QR code never leaves a hole beside it
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="grid gap-4">
            <Passkeys mfa={mfa} reload={session.reload} />
            <AuthenticatorApp mfa={mfa} reload={session.reload} />
          </div>
          <div className="grid gap-4">
            <RecoveryCodes mfa={mfa} reload={session.reload} />
            <Google />
          </div>
        </div>
      )}
    </>
  );
}
