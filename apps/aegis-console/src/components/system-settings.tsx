// The "Sistema" part of the Aegis page: email, the sign-in page links and the feedback webhook, edited in place.
import type { paths } from "@aegis/contracts";
import { type ComponentProps, useId, useState } from "react";
import { SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { ActionError, useAct } from "../ui";
import { askConfirm } from "./confirm-host";

export type SystemSettings = paths["/admin/settings"]["get"]["responses"][200]["content"]["application/json"];
type Key = "smtp" | "links" | "feedback";
type Done = (s: SystemSettings) => void;
// the API's zod limits
const HOST_MAX = 255;
const SECRET_MAX = 255;
const FROM_MAX = 320;
const URL_MAX = 500;

/** one row: the name on the left, its field on the right */
function FieldRow({ title, hint, ...p }: { title: string; hint?: string } & ComponentProps<"input">) {
  const id = useId();
  return <SettingsRow title={title} hint={hint} labelFor={id} action={<Input id={id} className="w-64 sm:w-96" {...p} />} />;
}

/** the card of fields, and under it Salvar (only with a change), Restaurar padrão (only when the console saved something) */
function Form({
  k,
  custom,
  dirty,
  save,
  onDone,
  extra,
  children,
}: {
  k: Key;
  custom: boolean;
  dirty: boolean;
  save: () => Promise<SystemSettings>;
  onDone: Done;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const act = useAct();
  const reset = async () => {
    if (!(await askConfirm("Restaurar o padrão do servidor? O que foi salvo aqui some.", { actionLabel: "Restaurar" }))) return;
    act.run(async () => onDone(await unwrap(client.DELETE("/admin/settings/{key}", { params: { path: { key: k } } }))));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        act.run(
          async () => onDone(await save()),
          () => notify("success", "Salvo."),
        );
      }}
    >
      <ul className={cn(cardClass, "overflow-hidden")}>{children}</ul>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {custom && (
          <Button type="button" variant="outline" disabled={act.busy} onClick={reset}>
            Restaurar padrão
          </Button>
        )}
        {extra}
        <Button type="submit" disabled={!dirty || act.busy}>
          Salvar
        </Button>
      </div>
      <ActionError error={act.error} />
    </form>
  );
}

/** a form's values, and whether they differ from the saved ones */
function useFields<T extends Record<string, string>>(initial: T) {
  const [v, setV] = useState(initial);
  const bind = (k: keyof T) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  return { v, bind, dirty: Object.keys(v).some((k) => v[k] !== initial[k]) };
}

function TestEmail({ disabled }: { disabled: boolean }) {
  const act = useAct();
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || act.busy}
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

export function SystemEmail({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const m = s.smtp;
  const keep = s.smtpSource === "console" && !!m?.passwordSet;
  const { v, bind, dirty } = useFields({
    host: m?.host ?? "",
    port: String(m?.port ?? 587),
    user: m?.user ?? "",
    password: "",
    from: m?.from ?? "",
  });
  return (
    <Form
      k="smtp"
      custom={s.smtpSource === "console"}
      dirty={dirty}
      onDone={onChange}
      extra={<TestEmail disabled={!m || dirty} />}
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
      <FieldRow title="Servidor" required maxLength={HOST_MAX} placeholder="smtp.example.com" {...bind("host")} />
      <FieldRow title="Porta" type="number" required min={1} max={65535} {...bind("port")} />
      <FieldRow title="Usuário" autoComplete="off" maxLength={SECRET_MAX} {...bind("user")} />
      <FieldRow
        title="Senha"
        hint={keep ? "Vazio mantém a senha salva." : undefined}
        type="password"
        autoComplete="new-password"
        maxLength={SECRET_MAX}
        placeholder={keep ? "••••••••" : undefined}
        {...bind("password")}
      />
      <FieldRow title="Remetente" required maxLength={FROM_MAX} placeholder="Aegis <no-reply@example.com>" {...bind("from")} />
    </Form>
  );
}

export function SystemLinks({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const l = s.links;
  const { v, bind, dirty } = useFields({ helpUrl: l.helpUrl ?? "", privacyUrl: l.privacyUrl ?? "" });
  return (
    <Form
      k="links"
      custom={l.source === "console"}
      dirty={dirty}
      onDone={onChange}
      save={() =>
        unwrap(client.PUT("/admin/settings/links", { body: { helpUrl: v.helpUrl || undefined, privacyUrl: v.privacyUrl || undefined } }))
      }
    >
      <FieldRow
        title="Ajuda"
        hint="Um link vazio não aparece no login."
        type="url"
        maxLength={URL_MAX}
        placeholder="https://"
        {...bind("helpUrl")}
      />
      <FieldRow title="Privacidade" type="url" maxLength={URL_MAX} placeholder="https://" {...bind("privacyUrl")} />
    </Form>
  );
}

export function SystemFeedback({ s, onChange }: { s: SystemSettings; onChange: Done }) {
  const f = s.feedback;
  const { v, bind, dirty } = useFields({ url: f.url ?? "" });
  return (
    <Form
      k="feedback"
      custom={f.source === "console"}
      dirty={dirty}
      onDone={onChange}
      save={() => unwrap(client.PUT("/admin/settings/feedback", { body: { url: v.url } }))}
    >
      <FieldRow
        title="Webhook"
        hint="Um webhook do Discord recebe cada feedback como mensagem."
        type="url"
        required
        maxLength={URL_MAX}
        placeholder="https://discord.com/api/webhooks/..."
        {...bind("url")}
      />
    </Form>
  );
}
