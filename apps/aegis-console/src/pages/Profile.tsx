import { ShieldAlertIcon, ShieldCheckIcon } from "lucide-react";
import { AvatarEditor } from "@/components/avatar";
import { Card } from "@/components/cards";
import { CopyField } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { CardContent } from "@/components/ui/card";
import { userAvatar } from "@/lib/avatar";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { ErrorBanner, Loading, PageHeader, useLoad } from "../ui";

/** Who you are in the Aegis: your picture, name and e-mail, and a summary of what protects the account. */
export default function Profile() {
  const s = useLoad(() => unwrap(client.GET("/admin/session")), []);
  if (s.loading) return <Loading what="perfil" shape="page" />;
  if (!s.data) return <ErrorBanner error={s.error} />;
  const me = s.data;
  const factors = me.mfa.passkeys + (me.mfa.totp ? 1 : 0);
  return (
    <>
      <PageHeader title="Perfil" description="Como você aparece para as outras pessoas no Aegis e nos aplicativos." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card title="Você">
          <CardContent className="flex items-center gap-4">
            <AvatarEditor
              round
              size={64}
              url={userAvatar(me.userId, me.avatarUpdatedAt)}
              name={me.name || me.email}
              seed={me.userId}
              upload={(image) => unwrap(client.PUT("/me/avatar", { body: { image } }))}
              remove={() => unwrap(client.DELETE("/me/avatar"))}
              onDone={s.reload}
            />
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold">{me.name}</div>
              <div className="text-xs text-muted-foreground">Clique na foto para trocar (PNG, JPEG ou WebP).</div>
            </div>
          </CardContent>
          <dl className="grid gap-3 border-t p-4 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Nome</dt>
            <dd>{me.name}</dd>
            <dt className="text-muted-foreground">E-mail</dt>
            <dd>
              <CopyField value={me.email} done="E-mail copiado." label="Copiar o e-mail" />
            </dd>
            <dt className="text-muted-foreground">ID</dt>
            <dd>
              <CopyField value={me.userId} done="ID copiado." label="Copiar o ID" className="font-mono text-xs text-muted-foreground" />
            </dd>
          </dl>
        </Card>
        <Card
          title="Segurança"
          action={
            <a className="text-sm text-link hover:underline" href={href("security")}>
              Gerenciar
            </a>
          }
        >
          <CardContent className="grid gap-3">
            <div className="flex items-center gap-2">
              {factors > 0 ? <ShieldCheckIcon className="size-4 text-ok" /> : <ShieldAlertIcon className="size-4 text-warn" />}
              <span>{factors > 0 ? "Segundo fator ativo" : "Sem segundo fator"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={me.mfa.passkeys ? "success" : "neutral"} dot={false}>
                {me.mfa.passkeys} {me.mfa.passkeys === 1 ? "chave de acesso" : "chaves de acesso"}
              </Badge>
              <Badge tone={me.mfa.totp ? "success" : "neutral"} dot={false}>
                App autenticador {me.mfa.totp ? "ligado" : "desligado"}
              </Badge>
              <Badge tone={me.mfa.recoveryCodes ? "success" : "neutral"} dot={false}>
                {me.mfa.recoveryCodes} códigos de recuperação
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
