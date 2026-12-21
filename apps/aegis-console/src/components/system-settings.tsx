// The "Sistema" part of the Aegis page: email, the sign-in page links and the feedback webhook. Each row shows its
// value, with Editar on the right.
import type { paths } from "@aegis/contracts";
import { type ReactNode, useState } from "react";
import { SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { notify } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { ActionError, FormDialog, TextField, useAct } from "../ui";
import { askConfirm } from "./confirm-host";

export type SystemSettings = paths["/admin/settings"]["get"]["responses"][200]["content"]["application/json"];
type Key = "smtp" | "links" | "feedback";
type Done = (s: SystemSettings) => void;
// the API's zod limits
const HOST_MAX = 255;
const SECRET_MAX = 255;
const FROM_MAX = 320;
const URL_MAX = 500;

const none = <span className="text-sm text-muted-foreground">Não definido</span>;
const Value = ({ v, mono }: { v?: string | null; mono?: boolean }) =>
  v ? (
    <span className={cn("block max-w-48 truncate text-sm sm:max-w-80", mono && "font-mono")} title={v}>
      {v}
    </span>
  ) : (
    none
  );

/** the value, then Editar */
const Shown = ({ children, edit }: { children: ReactNode; edit: ReactNode }) => (
  <div className="flex items-center gap-3">
    {children}
    {edit}
  </div>
);

/** the card, and under it Restaurar padrão (only when the console saved something) and any other button */
function Block({ k, custom, onDone, extra, children }: { k: Key; custom: boolean; onDone: Done; extra?: ReactNode; children: ReactNode }) {
  const act = useAct();
  const reset = async () => {
    if (!(await askConfirm("Restaurar o padrão do servidor? O que foi salvo aqui some.", { actionLabel: "Restaurar" }))) return;
    act.run(async () => onDone(await unwrap(client.DELETE("/admin/settings/{key}", { params: { path: { key: k } } }))));
  };
  return (
    <>
      <ul className={cn(cardClass, "overflow-hidden")}>{children}</ul>
      {(custom || extra) && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {custom && (
            <Button variant="outline" disabled={act.busy} onClick={reset}>
              Restaurar padrão
            </Button>
          )}
          {extra}
        </div>
      )}
      <ActionError error={act.error} />
    </>
  );
}

/** Editar on one row: a small form with its fields */
function Edit({
  title,
  save,
  onDone,
  children,
}: {
  title: string;
  save: () => Promise<SystemSettings>;
  onDone: Done;
  children: ReactNode;
}) {
  let saved: SystemSettings;
  return (
    <FormDialog
      trigger="Editar"
      title={title}
      submit={async () => {
        saved = await save();
      }}
      onDone={() => onDone(saved)}
    >
      {children}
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

/** the email server is one block: any row's Editar edits all of it */
function EditSmtp({ s, onDone }: { s: SystemSettings; onDone: Done }) {
  const m = s.smtp;
  const keep = s.smtpSource === "console" && !!m?.passwordSet;
  const [v, setV] = useState({ host: m?.host ?? "", port: String(m?.port ?? 587), user: m?.user ?? "", password: "", from: m?.from ?? "" });
  const bind = (k: keyof typeof v) => ({
    name: k,
    value: v[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }),
  });
  return (
    <Edit
      title="Servidor de e-mail"
      onDone={onDone}
      save={() =>
        unwrap(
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
        )
      }
    >
      <TextField label="Servidor" required maxLength={HOST_MAX} placeholder="smtp.example.com" {...bind("host")} />
      <TextField label="Porta" type="number" required min={1} max={65535} {...bind("port")} />
      <TextField label="Usuário" autoComplete="off" maxLength={SECRET_MAX} {...bind("user")} />
      <TextField
        label="Senha"
        type="password"
        autoComplete="new-password"
        maxLength={SECRET_MAX}
        help={keep ? "Vazio mantém a senha salva." : undefined}
        {...bind("password")}
      />
      <TextField label="Remetente" required maxLength={FROM_MAX} placeholder="Aegis <no-reply@example.com>" {...bind("from")} />
    </Edit>
  );
}

export function SystemEmail({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const m = s.smtp;
  const edit = <EditSmtp s={s} onDone={onChange} />;
  return (
    <Block k="smtp" custom={s.smtpSource === "console"} onDone={onChange} extra={m && <TestEmail />}>
      {m ? (
        <>
          <SettingsRow
            title="Servidor"
            action={
              <Shown edit={edit}>
                <Value v={`${m.host}:${m.port}`} mono />
              </Shown>
            }
          />
          <SettingsRow
            title="Usuário"
            action={
              <Shown edit={edit}>
                <Value v={m.user} />
              </Shown>
            }
          />
          <SettingsRow
            title="Senha"
            action={
              <Shown edit={edit}>
                <span className="text-sm">{m.passwordSet ? "Definida" : "Sem senha"}</span>
              </Shown>
            }
          />
          <SettingsRow
            title="Remetente"
            action={
              <Shown edit={edit}>
                <Value v={m.from} />
              </Shown>
            }
          />
        </>
      ) : (
        <SettingsRow title="Desligado" hint="Sem servidor, o Aegis não envia e-mails." action={edit} />
      )}
    </Block>
  );
}

/** one link of the sign-in page; saving it keeps the other */
function LinkRow({
  s,
  k,
  title,
  hint,
  onDone,
}: {
  s: SystemSettings;
  k: "helpUrl" | "privacyUrl";
  title: string;
  hint?: string;
  onDone: Done;
}) {
  const [v, setV] = useState(s.links[k] ?? "");
  const { helpUrl, privacyUrl } = s.links;
  return (
    <SettingsRow
      title={title}
      hint={hint}
      action={
        <Shown
          edit={
            <Edit
              title={title}
              onDone={onDone}
              save={() => unwrap(client.PUT("/admin/settings/links", { body: { helpUrl, privacyUrl, [k]: v || undefined } }))}
            >
              <TextField
                label="Endereço"
                name={k}
                type="url"
                maxLength={URL_MAX}
                placeholder="https://"
                help="Vazio tira o link do login."
                value={v}
                onChange={(e) => setV(e.target.value)}
              />
            </Edit>
          }
        >
          <Value v={s.links[k]} mono />
        </Shown>
      }
    />
  );
}

export function SystemLinks({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  return (
    <Block k="links" custom={s.links.source === "console"} onDone={onChange}>
      <LinkRow s={s} k="helpUrl" title="Ajuda" onDone={onChange} />
      <LinkRow s={s} k="privacyUrl" title="Privacidade" onDone={onChange} />
    </Block>
  );
}

export function SystemFeedback({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const f = s.feedback;
  const [v, setV] = useState(f.url ?? "");
  return (
    <Block k="feedback" custom={f.source === "console"} onDone={onChange}>
      <SettingsRow
        title="Webhook"
        hint="Um webhook do Discord recebe cada feedback como mensagem."
        action={
          <Shown
            edit={
              <Edit
                title="Webhook de feedback"
                onDone={onChange}
                save={() => unwrap(client.PUT("/admin/settings/feedback", { body: { url: v } }))}
              >
                <TextField
                  label="Endereço"
                  name="url"
                  type="url"
                  required
                  maxLength={URL_MAX}
                  placeholder="https://discord.com/api/webhooks/..."
                  value={v}
                  onChange={(e) => setV(e.target.value)}
                />
              </Edit>
            }
          >
            <Value v={f.url} mono />
          </Shown>
        }
      />
    </Block>
  );
}
