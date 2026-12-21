import { ShieldAlertIcon, ShieldCheckIcon, SquarePenIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { Card } from "@/components/cards";
import { CopyField } from "@/components/copy-button";
import { type MyOrg, ORG_ROLE_LABEL, PersonBadge } from "@/components/person-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent, cardListClass, cardRowClass } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { useMeChanged } from "@/lib/me";
import { cn } from "@/lib/utils";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { ActionError, ErrorBanner, Loading, useAct, useLoad } from "../ui";

type Me = Res<"/admin/session", "get">;

type MyApp = MyOrg["apps"][number];
function AppRow({ a, inside }: { a: MyApp; inside?: boolean }) {
  return (
    <li className={cn("flex items-center gap-3", cardRowClass, inside && "pl-15")}>
      <AppIcon id={a.id} url={a.iconUrl} name={a.name} size={inside ? 24 : 32} />
      <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
      {!a.open && <Badge tone="error">Suspenso</Badge>}
      <span className="max-w-1/2 truncate text-muted-foreground">{a.roles.join(", ") || "sem papel"}</span>
    </li>
  );
}

/** One company and, under it, what the person can use there. */
function OrgGroup({ o }: { o: MyOrg }) {
  return (
    <li>
      <div className="flex items-center gap-3 px-4 py-2.5 text-sm">
        <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{o.name}</span>
          <span className="block text-xs text-muted-foreground">{ORG_ROLE_LABEL[o.orgRole]}</span>
        </span>
        {!o.active && <Badge tone="error">Suspenso</Badge>}
        {o.apps.length === 0 && <span className="text-muted-foreground">Nenhum aplicativo</span>}
      </div>
      {o.apps.length > 0 && (
        <ul className="pb-1.5">
          {o.apps.map((a) => (
            <AppRow key={a.id} a={a} inside />
          ))}
        </ul>
      )}
    </li>
  );
}

const FIRST = 10;
/** Every company with its applications (the ones that have some come first), or only the company picked on the badge. */
function Access({ orgs, org }: { orgs: MyOrg[]; org: MyOrg | undefined }) {
  const [all, setAll] = useState(false);
  const one = org ?? (orgs.length === 1 ? orgs[0] : undefined);
  if (one)
    return (
      <Card title={`Seus acessos em ${one.name}`}>
        {one.apps.length > 0 ? (
          <ul key={one.id} className={cn(cardListClass, "animate-enter")}>
            {one.apps.map((a) => (
              <AppRow key={a.id} a={a} />
            ))}
          </ul>
        ) : (
          <CardContent key={one.id} className="animate-enter py-6 text-muted-foreground">
            Você não tem acesso a nenhum aplicativo nesta empresa ainda.
          </CardContent>
        )}
      </Card>
    );
  const sorted = [...orgs.filter((o) => o.apps.length > 0), ...orgs.filter((o) => o.apps.length === 0)];
  return (
    <Card title="Seus acessos">
      {sorted.length === 0 ? (
        <CardContent className="py-6 text-muted-foreground">Você ainda não está em nenhuma empresa.</CardContent>
      ) : (
        <ul className={cn(cardListClass, "animate-enter")}>
          {(all ? sorted : sorted.slice(0, FIRST)).map((o) => (
            <OrgGroup key={o.id} o={o} />
          ))}
          {!all && sorted.length > FIRST && (
            <li>
              <Button variant="ghost" className="h-11 w-full rounded-none text-muted-foreground" onClick={() => setAll(true)}>
                Mostrar todas as {sorted.length} empresas
              </Button>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid min-h-13 items-center gap-x-4 gap-y-1 px-4 py-2 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
    <span className="text-muted-foreground">{label}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

/**
 * The name, changed in place where it is clicked. `big` is the badge's title. The pencil has no block of its own on
 * hover: it only gets brighter.
 */
function NameField({ name, onSaved, big }: { name: string; onSaved: () => void; big?: boolean }) {
  const act = useAct();
  const [draft, setDraft] = useState<string | null>(null);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const next = draft?.trim();
    if (!next || next === name) return setDraft(null);
    act.run(
      () => unwrap(client.PATCH("/me", { body: { name: next } })),
      () => (notify("success", "Nome salvo."), setDraft(null), onSaved()),
    );
  };
  if (draft === null)
    return (
      <div className="flex min-w-0 items-center gap-2">
        {big ? (
          <h1 className="min-w-0 text-2xl leading-tight font-semibold tracking-tight text-balance break-words">{name}</h1>
        ) : (
          <span className="min-w-0 truncate">{name}</span>
        )}
        <button
          type="button"
          aria-label="Editar nome"
          title="Editar nome"
          className="shrink-0 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={() => setDraft(name)}
        >
          <SquarePenIcon aria-hidden className={big ? "size-4.5" : "size-4"} />
        </button>
      </div>
    );
  const size = big ? "sm" : "default";
  // on the narrow badge the field takes the whole line and the buttons go under it, on the right
  return (
    <form className={big ? "grid gap-2" : "flex flex-wrap gap-2"} onSubmit={save} onKeyDown={(e) => e.key === "Escape" && setDraft(null)}>
      <Input
        autoFocus
        aria-label="Nome"
        required
        maxLength={120}
        className="min-w-40 flex-1"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className={big ? "flex justify-end gap-2" : "contents"}>
        <Button type="button" variant="ghost" size={size} disabled={act.busy} onClick={() => setDraft(null)}>
          Cancelar
        </Button>
        <Button type="submit" variant="default" size={size} disabled={act.busy}>
          Salvar
        </Button>
      </div>
      <ActionError error={act.error} />
    </form>
  );
}

function Protection({ mfa }: { mfa: Me["mfa"] }) {
  const on = mfa.passkeys > 0 || mfa.totp;
  const fine = on && mfa.recoveryCodes > 0;
  const codes =
    mfa.recoveryCodes === 1
      ? "1 código de recuperação"
      : `${mfa.recoveryCodes || "nenhum"} ${mfa.recoveryCodes ? "códigos" : "código"} de recuperação`;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2">
        {fine ? <ShieldCheckIcon className="size-4 shrink-0 text-ok" /> : <ShieldAlertIcon className="size-4 shrink-0 text-warn" />}
        {on ? `Segundo fator ativo, ${codes}` : "Sem segundo fator"}
      </span>
      <a className="shrink-0 text-link hover:underline" href={href("security")}>
        Gerenciar
      </a>
    </div>
  );
}

/**
 * Who you are in Aegis: your data and everything you can use, in every company. The badge can narrow it to one company;
 * the one chosen in the top bar does not matter here, since the profile is the person's.
 */
export default function Profile() {
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const orgs = useLoad(() => unwrap(client.GET("/me/orgs")), []);
  const meChanged = useMeChanged();
  const [picked, setPicked] = useState<string>();
  const me = session.data;
  if ((session.loading && !me) || (orgs.loading && !orgs.data)) return <Loading what="perfil" shape="page" />;
  if (!me) return <ErrorBanner error={session.error} onRetry={session.reload} />;
  const mine = orgs.data ?? [];
  const org = mine.find((o) => o.id === picked);
  const changed = () => (session.reload(), meChanged());
  const name = me.name || me.email;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {/* on a wide screen the badge only accompanies, on the right; on a phone its company picker comes before the list */}
      <div className="w-full sm:max-w-80 lg:order-last">
        <PersonBadge
          id={me.userId}
          name={name}
          login={me.email}
          orgs={mine}
          org={org}
          onPick={setPicked}
          title={<NameField big name={name} onSaved={changed} />}
          photo={
            <AvatarEditor
              round
              size={96}
              url={userAvatar(me.userId, me.avatarUpdatedAt)}
              name={name}
              seed={me.userId}
              upload={(image) => unwrap(client.PUT("/me/avatar", { body: { image } }))}
              remove={() => unwrap(client.DELETE("/me/avatar"))}
              onDone={changed}
            />
          }
        />
      </div>
      <div className="grid gap-4">
        <Card title="Seus dados">
          <div className={cardListClass}>
            <Row label="Nome">
              <NameField name={name} onSaved={changed} />
            </Row>
            {/* the first owner may sign in with a plain name (root) */}
            <Row label={me.email.includes("@") ? "E-mail" : "Usuário"}>
              <CopyField value={me.email} done="Copiado." />
            </Row>
            <Row label="Proteção">
              <Protection mfa={me.mfa} />
            </Row>
          </div>
        </Card>
        {orgs.error ? <ErrorBanner error={orgs.error} onRetry={orgs.reload} /> : <Access orgs={mine} org={org} />}
      </div>
    </div>
  );
}
