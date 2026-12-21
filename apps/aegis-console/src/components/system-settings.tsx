// The "Sistema" part of the Aegis page: email, the sign-in page links and the feedback webhook. Each row shows its
// value in a box like a field; a click opens a small form (after Linear's settings).
import type { paths } from "@aegis/contracts";
import { PencilIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { fieldClass, Input } from "@/components/ui/input";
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

const none = <span className="text-muted-foreground">Não definido</span>;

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
            <Button variant="ghost" disabled={act.busy} onClick={reset}>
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

/** the value in a box like a field, a pencil on hover; a click opens a small form with its fields */
function Edit({
  title,
  value,
  save,
  onDone,
  children,
}: {
  title: string;
  value: ReactNode;
  save: () => Promise<SystemSettings>;
  onDone: Done;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  let saved: SystemSettings;
  return (
    <>
      <button
        type="button"
        aria-label={`Editar ${title}`}
        onClick={() => setOpen(true)}
        className={cn(fieldClass, "group flex h-9 w-64 cursor-pointer items-center gap-2 text-left sm:w-80")}
      >
        {value}
        <PencilIcon
          aria-hidden
          className="ml-auto size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        submit={async () => {
          saved = await save();
        }}
        onDone={() => onDone(saved)}
      >
        {children}
      </FormDialog>
    </>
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
function EditSmtp({ s, value, onDone }: { s: SystemSettings; value: ReactNode; onDone: Done }) {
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
      value={value}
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

/** the new password only: empty takes it out */
function EditPassword({ s, onDone }: { s: SystemSettings; onDone: Done }) {
  const m = s.smtp!;
  const [v, setV] = useState("");
  return (
    <Edit
      title="Senha do e-mail"
      value={m.passwordSet ? "••••••••" : <span className="text-muted-foreground">Sem senha</span>}
      onDone={onDone}
      save={() =>
        unwrap(
          client.PUT("/admin/settings/smtp", { body: { host: m.host, port: m.port, user: m.user, from: m.from, password: v || null } }),
        )
      }
    >
      <TextField
        label="Nova senha"
        name="password"
        type="password"
        autoComplete="new-password"
        maxLength={SECRET_MAX}
        help="Vazio tira a senha."
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
    </Edit>
  );
}

/** host and port together: a wrong one stops every email */
function EditServer({ s, onDone }: { s: SystemSettings; onDone: Done }) {
  const m = s.smtp!;
  const [v, setV] = useState({ host: m.host, port: String(m.port) });
  return (
    <Edit
      title="Servidor de e-mail"
      value={<span className="min-w-0 truncate font-mono">{`${m.host}:${m.port}`}</span>}
      onDone={onDone}
      save={() =>
        unwrap(
          client.PUT("/admin/settings/smtp", { body: { host: v.host, port: Number(v.port), user: m.user || undefined, from: m.from } }),
        )
      }
    >
      <TextField
        label="Servidor"
        name="host"
        required
        maxLength={HOST_MAX}
        value={v.host}
        onChange={(e) => setV({ ...v, host: e.target.value })}
      />
      <TextField
        label="Porta"
        name="port"
        type="number"
        required
        min={1}
        max={65535}
        value={v.port}
        onChange={(e) => setV({ ...v, port: e.target.value })}
      />
    </Edit>
  );
}

export function SystemEmail({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const m = s.smtp;
  const ids = { user: useId(), from: useId() };
  if (!m)
    return (
      <Block k="smtp" custom={s.smtpSource === "console"} onDone={onChange}>
        <SettingsRow
          title="Servidor"
          hint="Sem servidor, o Aegis não envia e-mails."
          action={<EditSmtp s={s} value={none} onDone={onChange} />}
        />
      </Block>
    );
  // one field at a time: the rest of the block goes as it is, and the password stays
  const put = (patch: Partial<{ host: string; port: number; user: string; from: string }>) => {
    const b = { host: m.host, port: m.port, user: m.user, from: m.from, ...patch };
    return unwrap(client.PUT("/admin/settings/smtp", { body: { ...b, user: b.user || undefined } }));
  };
  const text = "w-64 sm:w-80";
  return (
    <Block k="smtp" custom={s.smtpSource === "console"} onDone={onChange} extra={<TestEmail />}>
      <SettingsRow title="Servidor" action={<EditServer s={s} onDone={onChange} />} />
      <SettingsRow
        title="Usuário"
        labelFor={ids.user}
        action={
          <ModalField
            title="Usuário"
            id={ids.user}
            className={text}
            type="text"
            autoComplete="off"
            maxLength={SECRET_MAX}
            saved={m.user}
            onDone={onChange}
            save={(user) => put({ user })}
          />
        }
      />
      <SettingsRow title="Senha" action={<EditPassword s={s} onDone={onChange} />} />
      <SettingsRow
        title="Remetente"
        labelFor={ids.from}
        action={
          <BlurField
            id={ids.from}
            className={text}
            type="text"
            required
            maxLength={FROM_MAX}
            saved={m.from}
            onDone={onChange}
            save={(from) => put({ from })}
          />
        }
      />
    </Block>
  );
}

/** one value in a box; a click opens a modal with its field */
function ModalField({
  title,
  saved,
  save,
  onDone,
  id: _id,
  className,
  ...p
}: { title: string; saved?: string; save: (v: string) => Promise<SystemSettings>; onDone: Done } & ComponentProps<"input">) {
  const [v, setV] = useState(saved ?? "");
  return (
    <Edit
      title={title}
      value={saved ? <span className={cn("min-w-0 truncate", className?.includes("font-mono") && "font-mono")}>{saved}</span> : none}
      onDone={onDone}
      save={() => save(v.trim())}
    >
      <TextField label={title} value={v} onChange={(e) => setV(e.target.value)} {...p} />
    </Edit>
  );
}

/** a field saved when it loses focus (or on Enter); a refused value goes back to the saved one */
function BlurField({
  id,
  saved,
  save,
  onDone,
  ...p
}: { saved?: string; save: (v: string) => Promise<SystemSettings>; onDone: Done } & ComponentProps<"input">) {
  const [v, setV] = useState(saved ?? "");
  const act = useAct();
  const commit = () => {
    const next = v.trim();
    if (next === (saved ?? "")) return;
    if (p.required && !next) return setV(saved ?? "");
    act.run(
      async () => {
        try {
          onDone(await save(next));
        } catch (e) {
          setV(saved ?? ""); // refused: back to what is saved
          throw e;
        }
      },
      () => notify("success", "Salvo."),
    );
  };
  return (
    <>
      <Input
        id={id}
        className="w-64 font-mono sm:w-80"
        type="url"
        maxLength={URL_MAX}
        value={v}
        disabled={act.busy}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setV(saved ?? "");
        }}
        {...p}
      />
      <ActionError error={act.error} />
    </>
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
  const id = useId();
  const { helpUrl, privacyUrl } = s.links;
  return (
    <SettingsRow
      title={title}
      hint={hint}
      labelFor={id}
      action={
        <ModalField
          title={title}
          id={id}
          saved={s.links[k]}
          placeholder="https://"
          onDone={onDone}
          save={(v) => unwrap(client.PUT("/admin/settings/links", { body: { helpUrl, privacyUrl, [k]: v || undefined } }))}
        />
      }
    />
  );
}

export function SystemLinks({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  return (
    <Block k="links" custom={s.links.source === "console"} onDone={onChange}>
      <LinkRow s={s} k="helpUrl" title="Ajuda" hint="Um link vazio não aparece no login." onDone={onChange} />
      <LinkRow s={s} k="privacyUrl" title="Privacidade" onDone={onChange} />
    </Block>
  );
}

export function SystemFeedback({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const id = useId();
  return (
    <Block k="feedback" custom={s.feedback.source === "console"} onDone={onChange}>
      <SettingsRow
        title="Webhook"
        hint="Um webhook do Discord recebe cada feedback como mensagem."
        labelFor={id}
        action={
          <ModalField
            title="Webhook de feedback"
            id={id}
            saved={s.feedback.url}
            placeholder="https://discord.com/api/webhooks/..."
            onDone={onChange}
            required
            save={(v) => unwrap(client.PUT("/admin/settings/feedback", { body: { url: v } }))}
          />
        }
      />
    </Block>
  );
}
