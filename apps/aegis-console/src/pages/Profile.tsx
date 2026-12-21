import { SquarePenIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { Avatar, AvatarEditor } from "@/components/avatar";
import { CopyField } from "@/components/copy-button";
import { type MyOrg, ORG_ROLE_LABEL, PersonBadge } from "@/components/person-badge";
import { accountColumn, SettingsGroup, SettingsRow } from "@/components/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";
import { orgIcon, userAvatar } from "@/lib/avatar";
import { useMeChanged } from "@/lib/me";
import { usePermissions } from "@/lib/perms";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { ActionError, ErrorBanner, Loading, PageError, useAct, useLoad } from "../ui";
import { SecurityGroups } from "./Security";

type MyApp = MyOrg["apps"][number];
function AppRow({ a, inside }: { a: MyApp; inside?: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3 text-sm", !inside && "settings-row", inside && "py-2 pl-16")}>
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
    <li className="settings-row">
      <div className="flex items-center gap-3 px-4 py-3 text-sm">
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
function Access({ orgs, org, staff }: { orgs: MyOrg[]; org: MyOrg | undefined; staff?: boolean }) {
  const [all, setAll] = useState(false);
  const one = org ?? (orgs.length === 1 ? orgs[0] : undefined);
  if (one)
    return (
      <SettingsGroup
        title={`Seus acessos em ${one.name}`}
        description="Os aplicativos que você usa nesta organização, e o seu papel em cada um."
      >
        {one.apps.length > 0 ? (
          one.apps.map((a) => <AppRow key={a.id} a={a} />)
        ) : (
          <SettingsRow title="Nenhum aplicativo" hint="Você não tem acesso a nenhum aplicativo nesta organização ainda." />
        )}
      </SettingsGroup>
    );
  const sorted = [...orgs.filter((o) => o.apps.length > 0), ...orgs.filter((o) => o.apps.length === 0)];
  return (
    <SettingsGroup title="Seus acessos" description="As organizações em que você está e os aplicativos que usa em cada uma.">
      {sorted.length === 0 ? (
        <SettingsRow
          title="Nenhuma organização"
          hint={
            staff
              ? "Você vê as organizações pelo acesso ao Aegis, sem ser membro de nenhuma."
              : "Você ainda não é membro de nenhuma organização."
          }
        />
      ) : (
        <>
          {(all ? sorted : sorted.slice(0, FIRST)).map((o) => (
            <OrgGroup key={o.id} o={o} />
          ))}
          {!all && sorted.length > FIRST && (
            <li className="settings-row">
              <Button variant="ghost" className="h-11 w-full rounded-none text-muted-foreground" onClick={() => setAll(true)}>
                Mostrar todas as {sorted.length} organizações
              </Button>
            </li>
          )}
        </>
      )}
    </SettingsGroup>
  );
}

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

/**
 * Who you are in Aegis: your data and everything you can use, in every company. The badge can narrow it to one company;
 * the one chosen in the top bar does not matter here, since the profile is the person's.
 */
export default function Profile() {
  const session = useLoad(() => unwrap(client.GET("/admin/session")), []);
  const orgs = useLoad(() => unwrap(client.GET("/me/orgs")), []);
  const meChanged = useMeChanged();
  const staff = usePermissions(null).any;
  const [picked, setPicked] = useState<string>();
  const me = session.data;
  if ((session.loading && !me) || (orgs.loading && !orgs.data)) return <Loading what="perfil" shape="page" />;
  if (!me) return <PageError error={session.error} onRetry={session.reload} />;
  const mine = orgs.data ?? [];
  const org = mine.find((o) => o.id === picked);
  const changed = () => (session.reload(), meChanged());
  const name = me.name || me.email;
  const apps = new Set(mine.flatMap((o) => o.apps.map((x) => x.id))).size;
  return (
    <div className={cn(accountColumn, "grid items-start gap-x-6 gap-y-10 md:grid-cols-[minmax(0,1fr)_22rem]")}>
      {/* the badge on the right of your data; on a phone it comes first (its company picker filters the list) */}
      <div className="w-full sm:max-w-88 md:col-start-2 md:row-start-1">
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
      <div className="md:col-start-1 md:row-start-1">
        <SettingsGroup title="Seus dados">
          <SettingsRow title="Nome" action={<NameField name={name} onSaved={changed} />} />
          {/* the first owner may sign in with a plain name (root) */}
          {me.email.includes("@") ? (
            <SettingsRow
              title="E-mail"
              tone={me.emailVerifiedAt ? "success" : "warning"}
              hint={me.emailVerifiedAt ? `Verificado em ${new Date(me.emailVerifiedAt).toLocaleDateString("pt-BR")}` : "Não verificado"}
              action={<CopyField className="mx-0" value={me.email} done="Copiado." />}
            />
          ) : (
            <SettingsRow title="Usuário" action={<CopyField className="mx-0" value={me.email} done="Copiado." />} />
          )}
          <SettingsRow
            title="Conta criada em"
            action={<span className="text-muted-foreground tabular-nums">{new Date(me.createdAt).toLocaleDateString("pt-BR")}</span>}
          />
          <SettingsRow
            title="Organizações"
            action={<span className="text-muted-foreground tabular-nums">{orgs.data ? mine.length : "..."}</span>}
          />
          <SettingsRow
            title="Aplicativos"
            hint="Os que você usa em alguma organização."
            action={<span className="text-muted-foreground tabular-nums">{orgs.data ? apps : "..."}</span>}
          />
        </SettingsGroup>
      </div>
      {/* below the badge, the whole width */}
      <div className="md:col-span-2">
        <SecurityGroups mfa={me.mfa} reload={session.reload} />
        {orgs.error ? <ErrorBanner error={orgs.error} onRetry={orgs.reload} /> : <Access orgs={mine} org={org} staff={staff} />}
      </div>
    </div>
  );
}
