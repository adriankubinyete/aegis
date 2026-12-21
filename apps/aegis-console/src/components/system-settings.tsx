// The "Sistema" part of the Aegis page: email, the sign-in page links and the feedback webhook, set here over the env.
import type { paths } from "@aegis/contracts";
import { useState } from "react";
import { SettingsGroup, SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import { client, unwrap } from "../api";
import { ActionError, FormDialog, TextField, useAct } from "../ui";
import { askConfirm } from "./confirm-host";

export type SystemSettings = paths["/admin/settings"]["get"]["responses"][200]["content"]["application/json"];
type Key = "smtp" | "links" | "feedback";
// the API's zod limits
const HOST_MAX = 255;
const SECRET_MAX = 255;
const FROM_MAX = 320;
const URL_MAX = 500;

const from = (source: "console" | "env") => (source === "console" ? "Salvo aqui no console." : "Vem do env do servidor.");

/** "Voltar ao env": only when the console saved something */
function BackToEnv({ k, what, show, onDone }: { k: Key; what: string; show: boolean; onDone: (s: SystemSettings) => void }) {
  const act = useAct();
  if (!show) return null;
  return (
    <>
      <Button
        variant="outline"
        disabled={act.busy}
        onClick={async () => {
          if (!(await askConfirm(`Voltar ${what} ao env? O que foi salvo aqui some.`, { actionLabel: "Voltar ao env" }))) return;
          act.run(async () => onDone(await unwrap(client.DELETE("/admin/settings/{key}", { params: { path: { key: k } } }))));
        }}
      >
        Voltar ao env
      </Button>
      <ActionError error={act.error} />
    </>
  );
}

function EditSmtp({ s, onDone }: { s: SystemSettings; onDone: (s: SystemSettings) => void }) {
  const [v, setV] = useState({
    host: s.smtp?.host ?? "",
    port: String(s.smtp?.port ?? 587),
    user: s.smtp?.user ?? "",
    password: "",
    from: s.smtp?.from ?? "",
  });
  const keep = s.smtpSource === "console" && !!s.smtp?.passwordSet;
  const f = (k: keyof typeof v) => ({
    value: v[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }),
  });
  let saved: SystemSettings;
  return (
    <FormDialog
      trigger="Editar"
      title="Servidor de e-mail"
      description="Vale a partir do próximo e-mail, sem reiniciar."
      submit={async () => {
        saved = await unwrap(
          client.PUT("/admin/settings/smtp", {
            body: {
              host: v.host,
              port: Number(v.port),
              user: v.user || undefined,
              from: v.from,
              // empty keeps the one saved here
              ...(v.password ? { password: v.password } : keep ? {} : { password: null }),
            },
          }),
        );
      }}
      onDone={() => onDone(saved)}
    >
      <TextField label="Servidor" name="host" required maxLength={HOST_MAX} placeholder="smtp.example.com" {...f("host")} />
      <TextField label="Porta" name="port" type="number" required min={1} max={65535} {...f("port")} />
      <TextField label="Usuário" name="user" autoComplete="off" maxLength={SECRET_MAX} {...f("user")} />
      <TextField
        label="Senha"
        name="password"
        type="password"
        autoComplete="new-password"
        maxLength={SECRET_MAX}
        help={keep ? "Deixe vazio para manter a senha salva." : undefined}
        {...f("password")}
      />
      <TextField label="Remetente" name="from" required maxLength={FROM_MAX} placeholder="Aegis <no-reply@example.com>" {...f("from")} />
    </FormDialog>
  );
}

function TestEmail() {
  const act = useAct();
  return (
    <>
      <Button
        variant="outline"
        disabled={act.busy}
        onClick={() =>
          act.run(
            () => unwrap(client.POST("/admin/settings/smtp/test")),
            () => notify("success", "E-mail de teste enviado para o seu endereço."),
          )
        }
      >
        Enviar teste
      </Button>
      <ActionError error={act.error} />
    </>
  );
}

function EditUrls({
  title,
  fields,
  save,
  onDone,
}: {
  title: string;
  fields: { name: string; label: string; value?: string; required?: boolean }[];
  save: (v: Record<string, string>) => Promise<SystemSettings>;
  onDone: (s: SystemSettings) => void;
}) {
  const [v, setV] = useState(Object.fromEntries(fields.map((x) => [x.name, x.value ?? ""])));
  let saved: SystemSettings;
  return (
    <FormDialog
      trigger="Editar"
      title={title}
      submit={async () => {
        saved = await save(v);
      }}
      onDone={() => onDone(saved)}
    >
      {fields.map((x) => (
        <TextField
          key={x.name}
          label={x.label}
          name={x.name}
          type="url"
          required={x.required}
          maxLength={URL_MAX}
          placeholder="https://"
          value={v[x.name]}
          onChange={(e) => setV({ ...v, [x.name]: e.target.value })}
        />
      ))}
    </FormDialog>
  );
}

const Actions = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>;
const none = <span className="text-muted-foreground">—</span>;

export function SystemEmail({ s, onChange }: { s: SystemSettings; onChange: (s: SystemSettings) => void }) {
  return (
    <SettingsGroup
      title="Servidor de e-mail"
      description={from(s.smtpSource)}
      action={
        <Actions>
          <BackToEnv k="smtp" what="o e-mail" show={s.smtpSource === "console"} onDone={onChange} />
          {s.smtp && <TestEmail />}
          <EditSmtp s={s} onDone={onChange} />
        </Actions>
      }
    >
      {s.smtp ? (
        <>
          <SettingsRow title="Servidor" action={<span className="font-mono text-sm">{`${s.smtp.host}:${s.smtp.port}`}</span>} />
          <SettingsRow title="Usuário" action={s.smtp.user ? <span className="text-sm">{s.smtp.user}</span> : none} />
          <SettingsRow title="Senha" action={<span className="text-sm">{s.smtp.passwordSet ? "Definida" : "Sem senha"}</span>} />
          <SettingsRow title="Remetente" action={<span className="text-sm">{s.smtp.from}</span>} />
        </>
      ) : (
        <SettingsRow title="Desligado" hint="Sem servidor, o Aegis não envia e-mails de recuperação nem de convite." />
      )}
    </SettingsGroup>
  );
}

export function SystemLinks({ s, onChange }: { s: SystemSettings; onChange: (s: SystemSettings) => void }) {
  const l = s.links;
  return (
    <SettingsGroup
      title="Links do login"
      description={from(l.source)}
      action={
        <Actions>
          <BackToEnv k="links" what="os links" show={l.source === "console"} onDone={onChange} />
          <EditUrls
            title="Links do login"
            fields={[
              { name: "helpUrl", label: "Ajuda", value: l.helpUrl },
              { name: "privacyUrl", label: "Privacidade", value: l.privacyUrl },
            ]}
            save={(v) =>
              unwrap(
                client.PUT("/admin/settings/links", { body: { helpUrl: v.helpUrl || undefined, privacyUrl: v.privacyUrl || undefined } }),
              )
            }
            onDone={onChange}
          />
        </Actions>
      }
    >
      <SettingsRow title="Ajuda" hint="Um link vazio não aparece no login." action={l.helpUrl ? <Url u={l.helpUrl} /> : none} />
      <SettingsRow title="Privacidade" action={l.privacyUrl ? <Url u={l.privacyUrl} /> : none} />
    </SettingsGroup>
  );
}

export function SystemFeedback({ s, onChange }: { s: SystemSettings; onChange: (s: SystemSettings) => void }) {
  const f = s.feedback;
  return (
    <SettingsGroup
      title="Webhook de feedback"
      description={from(f.source)}
      action={
        <Actions>
          <BackToEnv k="feedback" what="o feedback" show={f.source === "console"} onDone={onChange} />
          <EditUrls
            title="Webhook de feedback"
            fields={[{ name: "url", label: "Endereço", value: f.url, required: true }]}
            save={(v) => unwrap(client.PUT("/admin/settings/feedback", { body: { url: v.url ?? "" } }))}
            onDone={onChange}
          />
        </Actions>
      }
    >
      <SettingsRow
        title="Endereço"
        hint="Sem endereço, o botão de feedback some da barra lateral."
        action={f.url ? <Url u={f.url} /> : none}
      />
    </SettingsGroup>
  );
}

const Url = ({ u }: { u: string }) => (
  <span className="block max-w-64 truncate font-mono text-sm sm:max-w-96" title={u}>
    {u}
  </span>
);
