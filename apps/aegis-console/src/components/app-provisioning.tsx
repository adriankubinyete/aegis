import { Avatar } from "@/components/avatar";
import { Card } from "@/components/cards";
import { askConfirm } from "@/components/confirm-host";
import { CardContent } from "@/components/ui/card";
import { notify } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { orgIcon } from "@/lib/avatar";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { ActionError, ErrorBanner, Loading, LockedTip, useAct, useLoad } from "../ui";

type App = Res<"/admin/apps/{id}", "get">;
const SHOWN = 10;

/** Lets the app's own server manage organizations and people (`/v1`), and shows the ones it manages. */
export function AppProvisioning({ app: a, onDone }: { app: App; onDone: () => void }) {
  const act = useAct();
  const orgs = useLoad(
    () =>
      a.provisioning
        ? unwrap(client.GET("/admin/orgs", { params: { query: { managedBy: a.id, limit: SHOWN, sort: "name", dir: "asc" } } }))
        : Promise.resolve(undefined),
    [a.id, a.provisioning],
  );
  const toggle = async (on: boolean) => {
    const question = on
      ? `Deixar ${a.name} gerenciar organizações e usuários? O servidor dele poderá criar organizações e contas, e mudar os acessos ao próprio aplicativo, só nas organizações que ele criar ou que você liberar.`
      : `Impedir ${a.name} de gerenciar organizações e usuários? As chamadas dele param na hora. Quem já tem acesso continua entrando.`;
    if (!(await askConfirm(question, { actionLabel: on ? "Permitir" : "Impedir", danger: !on }))) return;
    act.run(
      () => unwrap(client.PATCH("/admin/apps/{id}", { params: { path: { id: a.id } }, body: { provisioning: on } })),
      () => (notify("success", on ? "Gerenciamento liberado." : "Gerenciamento desligado."), onDone()),
    );
  };
  const more = (orgs.data?.total ?? 0) - SHOWN;
  return (
    <Card
      title="Gerenciar organizações e usuários"
      action={
        <span className="inline-flex items-center gap-1.5">
          <Switch
            checked={a.provisioning}
            disabled={act.busy || !a.confidential}
            aria-label={`${a.name} pode gerenciar organizações e usuários`}
            onCheckedChange={toggle}
          />
          {!a.confidential && <LockedTip reason="Só um aplicativo confidencial (com client secret) pode se identificar sem uma pessoa." />}
        </span>
      }
    >
      <CardContent className="grid gap-3">
        <ActionError error={act.error} />
        <p className="max-w-3xl text-muted-foreground">
          O servidor do aplicativo cria organizações e pessoas pela API <code className="font-mono text-xs">/v1</code>, só nas organizações
          dele e só com os papéis dele. Ele nunca troca a senha de ninguém.
        </p>
        {a.provisioning && (
          <div>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">Organizações que ele gerencia</h3>
            <ErrorBanner error={orgs.error} onRetry={orgs.reload} />
            {orgs.loading ? (
              <Loading what="organizações" shape="lines" />
            ) : !orgs.data?.items.length ? (
              <p className="text-muted-foreground">
                Nenhuma ainda. As que ele criar aparecem aqui; para passar uma que já existe, abra a organização e use a aba Aplicativos.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {orgs.data.items.map((o) => (
                  <a
                    key={o.id}
                    href={`${href("orgs", o.id)}#aplicativos`}
                    className="inline-flex h-7 max-w-56 items-center gap-1.5 rounded-md bg-foreground/8 pr-2 pl-1 text-xs transition-colors hover:bg-foreground/14"
                  >
                    <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={20} />
                    <span className="truncate">{o.name}</span>
                  </a>
                ))}
                {more > 0 && <span className="text-xs text-muted-foreground">e mais {more}</span>}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
