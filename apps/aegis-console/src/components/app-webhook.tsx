import { KeyRoundIcon, RotateCwIcon, SendIcon, TrashIcon } from "lucide-react";
import { useState } from "react";
import { KvRow } from "@/components/cards";
import { askConfirm } from "@/components/confirm-host";
import { showLink } from "@/components/link-host";
import { RowActions } from "@/components/row-actions";
import { EditBox } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { notify } from "@/components/ui/sonner";
import { EVENT } from "@/lib/events";
import { client, type Res, unwrap } from "../api";
import { ActionError, ErrorBanner, FormDialog, Loading, TextField, URI_MAX, useAct, useLoad, when } from "../ui";

type App = Res<"/admin/apps/{id}", "get">;
type Delivery = Res<"/admin/apps/{id}/webhook", "get">["recent"][number];
const TYPE: Record<string, string> = {
  "member.updated": "Acesso de uma pessoa mudou",
  "org.updated": "Organização mudou",
  "user.signed_out": "Encerrar as sessões de uma pessoa",
  "user.deleted": "Conta excluída",
};
const STATE = {
  sent: { label: "Entregue", tone: "success" },
  waiting: { label: "Na fila", tone: "warning" },
  failed: { label: "Falhou", tone: "error" },
} as const;
const REASON: Record<string, string> = {
  timeout: "sem resposta em 10 segundos",
  "connection failed": "não foi possível conectar",
  "Webhook address not found by name": "endereço não encontrado",
  "Webhook address must use https": "precisa ser https",
  "Webhook address not allowed": "endereço não permitido",
};
/** why a call did not work, for people */
const why = (d: { last_status: number | null; last_error: string | null }) =>
  d.last_error ? (REASON[d.last_error] ?? d.last_error) : d.last_status ? `respondeu ${d.last_status}` : "";
const showSecret = (secret: string) =>
  showLink({
    title: "Segredo do webhook",
    text: "Guarde no servidor do aplicativo: é com ele que o aplicativo confere que a chamada veio do Aegis.",
    link: secret,
    what: "segredo",
  });

/** Rows of the app's integration card: where Aegis tells the app that access to it changed, and how the latest calls went. */
export function AppWebhook({ app: a }: { app: App }) {
  const p = { params: { path: { id: a.id } } };
  const hook = useLoad(() => unwrap(client.GET("/admin/apps/{id}/webhook", p)), [a.id]);
  const act = useAct();
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState(false);
  const h = hook.data;
  const test = () =>
    act.run(async () => {
      const r = await unwrap(client.POST("/admin/apps/{id}/webhook/test", p));
      if (r.ok) notify("success", "O aplicativo respondeu.", { description: `Status ${r.status}.` });
      else notify("warning", "O teste falhou.", { description: `Motivo: ${why({ last_status: r.status, last_error: r.error })}.` });
    });
  const rotate = async () => {
    if (!(await askConfirm("Gerar um novo segredo? O atual continua valendo por 24 horas.", { actionLabel: "Gerar" }))) return;
    act.run(async () => showSecret((await unwrap(client.POST("/admin/apps/{id}/webhook/secret", p))).secret));
  };
  const remove = async () => {
    const question = `Remover o webhook de ${a.name}? Ele deixa de saber quando alguém é suspenso ou removido, e os avisos na fila são descartados.`;
    if (!(await askConfirm(question, { actionLabel: "Remover", danger: true }))) return;
    act.run(() => unwrap(client.DELETE("/admin/apps/{id}/webhook", p)), hook.reload);
  };
  const retry = () =>
    act.run(
      () => unwrap(client.POST("/admin/apps/{id}/webhook/retry", p)),
      () => (notify("success", "Avisos de volta na fila."), hook.reload()),
    );
  return (
    <>
      <KvRow
        label="Webhook"
        action={
          h && (
            <>
              <EditBox label="Editar o endereço do webhook" onClick={() => setEditing(true)}>
                {h.url ? (
                  <code className="font-mono text-xs" title={h.url}>
                    {h.url}
                  </code>
                ) : (
                  <span className="text-muted-foreground">Não definido</span>
                )}
              </EditBox>
              {h.url && (
                <RowActions
                  label="Ações do webhook"
                  disabled={act.busy}
                  actions={[
                    { label: "Enviar teste", icon: <SendIcon />, onSelect: test },
                    { label: "Gerar novo segredo", icon: <KeyRoundIcon />, onSelect: () => void rotate() },
                    ...(h.failed ? [{ label: `Reenviar ${h.failed} com falha`, icon: <RotateCwIcon />, onSelect: retry }] : []),
                    { label: "Remover webhook", icon: <TrashIcon />, danger: true, onSelect: () => void remove() },
                  ]}
                />
              )}
            </>
          )
        }
      >
        <ErrorBanner error={hook.error} onRetry={hook.reload} />
        <ActionError error={act.error} />
        {hook.loading ? (
          <Loading what="webhook" shape="lines" />
        ) : (
          h && (
            <>
              <span className="text-muted-foreground">
                {h.url
                  ? "O Aegis chama este endereço quando o acesso de alguém ao app muda."
                  : "Sem ele, o app só sabe que alguém perdeu o acesso quando o token vence."}
              </span>
              <FormDialog
                open={editing}
                onOpenChange={setEditing}
                title="Endereço do webhook"
                description="O Aegis chama este endereço quando o acesso de alguém ao aplicativo muda."
                submit={async () => {
                  const r = await unwrap(client.PUT("/admin/apps/{id}/webhook", { ...p, body: { url } }));
                  if (r.secret) showSecret(r.secret);
                  else notify("success", "Endereço salvo.");
                }}
                onDone={() => (setUrl(""), hook.reload())}
              >
                <TextField
                  label="URL"
                  name="url"
                  type="url"
                  required
                  maxLength={URI_MAX}
                  placeholder={h.url ?? "https://app.exemplo.com.br/webhooks/aegis"}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </FormDialog>
            </>
          )
        )}
      </KvRow>
      {h?.url && (
        <KvRow label="Últimos avisos">
          <Deliveries items={h.recent} pending={h.pending} failed={h.failed} />
        </KvRow>
      )}
    </>
  );
}

function Deliveries({ items, pending, failed }: { items: Delivery[]; pending: number; failed: number }) {
  if (!items.length) return <p className="text-muted-foreground">Nenhum aviso enviado ainda.</p>;
  return (
    <div>
      {(pending > 0 || failed > 0) && (
        <p className="mb-1 text-xs text-muted-foreground">
          {[pending > 0 && `${pending} na fila`, failed > 0 && `${failed} com falha`].filter(Boolean).join(" · ")}
        </p>
      )}
      <ul className="divide-y">
        {items.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-1.5">
            <span className="min-w-0 truncate">
              {TYPE[d.type] ?? EVENT[d.type] ?? d.type}
              {d.state !== "sent" && why(d) && (
                <span className="text-muted-foreground">
                  {" "}
                  · {why(d)} ({d.attempts} {d.attempts === 1 ? "tentativa" : "tentativas"})
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="text-xs text-muted-foreground tabular-nums">{when(d.at)}</span>
              <Badge tone={STATE[d.state].tone}>{STATE[d.state].label}</Badge>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
