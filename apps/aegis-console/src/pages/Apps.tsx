import { AppWindowIcon, GlobeIcon, PauseCircleIcon, PlayCircleIcon, ServerIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { ChipInput } from "@/components/chip-input";
import { activeCount, FilterMenu, type Filters } from "@/components/filter-menu";
import { WIDE_MODAL } from "@/components/group-parts";
import { showLink } from "@/components/link-host";
import { ListCount, LoadMore } from "@/components/load-more";
import { type BulkAction, BulkActions, SelectAllBox, SelectBox } from "@/components/selection-bar";
import { SortHead, useSort } from "@/components/sort-head";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { isRedirectUri, redirectUriProblem } from "@/lib/chips";
import { usePagedList } from "@/lib/paged";
import { usePermissions } from "@/lib/perms";
import { useSelection } from "@/lib/selection";
import { cn } from "@/lib/utils";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
import {
  ErrorBanner,
  Field,
  FormDialog,
  isForbidden,
  ListBody,
  NoAccess,
  PageHeader,
  SwitchRow,
  TextField,
  URI_LIST_ITEMS,
  URI_MAX,
} from "../ui";

const p = (id: string) => ({ params: { path: { id } } });
const APP_BULK: BulkAction[] = [
  {
    label: "Suspender",
    icon: <PauseCircleIcon />,
    done: ["suspenso", "suspensos"],
    confirm: {
      title: "Suspender os aplicativos selecionados?",
      description: "Ninguém entra neles e os refresh tokens são revogados até reativar. Os access tokens já emitidos valem até expirar.",
    },
    run: (id) => unwrap(client.POST("/admin/apps/{id}/suspend", p(id))),
  },
  {
    label: "Reativar",
    icon: <PlayCircleIcon />,
    done: ["reativado", "reativados"],
    run: (id) => unwrap(client.POST("/admin/apps/{id}/unsuspend", p(id))),
  },
  {
    label: "Excluir",
    icon: <Trash2Icon />,
    done: ["excluído", "excluídos"],
    danger: true,
    confirm: {
      title: "Excluir os aplicativos selecionados?",
      description:
        "Os papéis, as permissões e o ícone deles são apagados, e ninguém entra mais neles. Um aplicativo liberado para alguma organização não é excluído. Não dá para desfazer.",
      word: "excluir",
    },
    run: (id) => unwrap(client.DELETE("/admin/apps/{id}", p(id))),
  },
];

/** the two kinds of client, as the person thinks of them: where the app runs */
const KINDS = [
  { confidential: true, title: "Com servidor", hint: "Confidencial: guarda um client secret.", icon: <ServerIcon className="size-4" /> },
  { confidential: false, title: "No navegador ou celular", hint: "Público: entra só com PKCE.", icon: <GlobeIcon className="size-4" /> },
];
/** a slug from a name: "Painel de Vendas" → "painel-de-vendas" */
export const toSlug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");

export default function Apps() {
  const { can } = usePermissions(null);
  const scope = useOrgScope();
  // scoped: only the apps the chosen org is entitled to
  const [q, setQ] = useState("");
  // paged by the API; the search runs there too
  const sort = useSort<"slug" | "name" | "createdAt">({ sort: "slug", dir: "asc" }, ["createdAt"]);
  const [filters, setFilters] = useState<Filters>({});
  const apps = usePagedList(
    (a) =>
      unwrap(
        client.GET("/admin/apps", {
          params: {
            query: {
              ...a,
              sort: sort.sort,
              dir: sort.dir,
              orgId: scope ?? undefined,
              status: filters.status as "ACTIVE" | "SUSPENDED" | undefined,
            },
          },
        }),
      ),
    [scope, sort.sort, sort.dir, filters],
    q,
  );
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [confidential, setConfidential] = useState(true);
  const [slugTouched, setSlugTouched] = useState(false);
  const [redirects, setRedirects] = useState<string[]>([]);
  const [logout, setLogout] = useState<string[]>([]);
  const [mfa, setMfa] = useState(false);
  const shown = apps.data;
  const manage = can("catalog:manage");
  const sel = useSelection(apps.items.map((a) => a.id));

  if (isForbidden(apps.error)) return <NoAccess what="os aplicativos" />;
  return (
    <>
      <PageHeader
        title="Aplicativos"
        description="Os sistemas que usam o Aegis para entrar: credenciais OIDC, papéis e permissões de cada um."
      >
        {can("catalog:manage") && (
          <FormDialog
            trigger="Novo aplicativo"
            create
            icon={<AppWindowIcon />}
            title="Criar aplicativo"
            subtitle="Um sistema que entra pelo Aegis com OIDC."
            className={WIDE_MODAL}
            submitLabel="Criar"
            submit={async () => {
              const a = await unwrap(
                client.POST("/admin/apps", {
                  body: { slug, name, confidential, redirectUris: redirects, postLogoutRedirectUris: logout, requireMfa: mfa },
                }),
              );
              if (a.clientSecret)
                showLink({
                  title: "Client secret",
                  text: "Guarde no servidor do aplicativo: ele aparece só desta vez.",
                  link: a.clientSecret,
                  what: "secret",
                });
            }}
            onDone={() => (setSlug(""), setSlugTouched(false), setName(""), setRedirects([]), setLogout([]), apps.reload())}
          >
            <TextField
              label="Nome"
              name="name"
              required
              maxLength={120}
              placeholder="Painel de vendas"
              value={name}
              onChange={(e) => (setName(e.target.value), slugTouched || setSlug(toSlug(e.target.value)))}
            />
            <TextField
              label="Slug"
              name="slug"
              help={`Identificador fixo que vai nas permissões (${slug || "slug"}:recurso:ação): letras minúsculas, números, - e _, começando por uma letra.`}
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              className="font-mono"
              value={slug}
              onChange={(e) => (setSlugTouched(true), setSlug(e.target.value))}
            />
            <fieldset className="grid gap-1.5">
              <legend className="mb-1.5 text-sm text-muted-foreground">Onde o app roda</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {KINDS.map((k) => (
                  <label
                    key={k.title}
                    className={cn(
                      "grid cursor-pointer gap-0.5 rounded-lg border p-3 transition-colors duration-100 hover:bg-surface-2 has-focus-visible:outline-2 has-focus-visible:outline-ring",
                      confidential === k.confidential && "border-link bg-link/8 hover:bg-link/8",
                    )}
                  >
                    <input
                      type="radio"
                      name="kind"
                      className="sr-only"
                      checked={confidential === k.confidential}
                      onChange={() => setConfidential(k.confidential)}
                    />
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {k.icon}
                      {k.title}
                    </span>
                    <span className="text-xs text-muted-foreground">{k.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field
              label="URIs de redirecionamento"
              name="redirectUris"
              help="Para onde o Aegis devolve a pessoa depois do login. Tem que ser idêntica à que o app envia, com http:// ou https://. Enter ou vírgula adiciona; dá para colar várias."
            >
              {(id, s) => (
                <ChipInput
                  id={id}
                  maxLength={URI_MAX}
                  value={redirects}
                  onChange={(v) => {
                    s.onEdit();
                    setRedirects(v);
                  }}
                  max={URI_LIST_ITEMS}
                  validate={isRedirectUri}
                  problem={redirectUriProblem}
                  invalid={s.invalid}
                  describedBy={s.describedBy}
                  noun="URIs"
                  placeholder="https://app.exemplo.com.br/callback"
                />
              )}
            </Field>
            <Field
              label="URIs pós-logout"
              name="postLogoutRedirectUris"
              help="Opcional: para onde o Aegis pode mandar a pessoa depois de sair. Mesmas regras das URIs de redirecionamento."
            >
              {(id, s) => (
                <ChipInput
                  id={id}
                  maxLength={URI_MAX}
                  value={logout}
                  onChange={(v) => {
                    s.onEdit();
                    setLogout(v);
                  }}
                  max={URI_LIST_ITEMS}
                  validate={isRedirectUri}
                  problem={redirectUriProblem}
                  invalid={s.invalid}
                  describedBy={s.describedBy}
                  noun="URIs"
                  placeholder="https://app.exemplo.com.br/"
                />
              )}
            </Field>
            <SwitchRow
              label="Exigir segundo fator"
              help="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
              checked={mfa}
              onChange={setMfa}
            />
          </FormDialog>
        )}{" "}
      </PageHeader>
      <ErrorBanner error={apps.error} onRetry={apps.reload} />
      {/* the search and the filters stay while loading, so a new filter never makes them jump */}
      <TableToolbar hidden={sel.count > 0}>
        <div className="flex items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar aplicativos..." />
          <FilterMenu
            fields={[
              {
                key: "status",
                label: "Situação",
                all: "Todas as situações",
                options: [
                  ["ACTIVE", "Ativo"],
                  ["SUSPENDED", "Suspenso"],
                ],
              },
            ]}
            value={filters}
            onChange={setFilters}
          />
        </div>
        <ListCount shown={apps.items.length} total={apps.total} noun="aplicativos" />
      </TableToolbar>
      {manage && (
        <BulkActions
          sel={sel}
          noun={["aplicativo", "aplicativos"]}
          nameOf={(id) => apps.items.find((a) => a.id === id)?.name ?? id}
          actions={APP_BULK}
          onDone={apps.reload}
        />
      )}
      <ListBody
        loading={apps.loading}
        what="aplicativos"
        none="Nenhum aplicativo."
        count={shown?.length}
        q={q}
        filtered={activeCount(filters) > 0}
      >
        <Table>
          <TableHeader>
            <TableRow>
              {manage && (
                <TableHead className="w-10">
                  <SelectAllBox sel={sel} label="Selecionar todos os aplicativos da lista" />
                </TableHead>
              )}
              <SortHead field="name" sort={sort}>
                Nome
              </SortHead>
              <SortHead field="slug" sort={sort}>
                Slug
              </SortHead>
              <TableHead>
                Client ID <HelpTip small text="O identificador público que o app usa no OIDC (client_id)." label="Ajuda: Client ID" />
              </TableHead>
              <TableHead>
                Tipo{" "}
                <HelpTip
                  small
                  text="Para apps com servidor, que guardam um secret com segurança. Desmarque para apps no navegador ou no celular (cliente público, só PKCE)."
                  label="Ajuda: Tipo"
                />
              </TableHead>
              <TableHead className="w-28">
                2º fator{" "}
                <HelpTip small text="Toda entrada neste aplicativo pede uma chave de acesso, além da senha." label="Ajuda: 2º fator" />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(shown ?? []).map((a) => (
              <TableRow key={a.id} href={href("apps", a.id)}>
                {manage && (
                  <TableCell>
                    <SelectBox sel={sel} id={a.id} label={`Selecionar ${a.name}`} />
                  </TableCell>
                )}
                <TableCell>
                  <span className="flex items-center gap-2.5">
                    <AppIcon id={a.id} url={a.iconUrl} name={a.name} size={22} />
                    <a className="font-medium" href={href("apps", a.id)}>
                      {a.name}
                    </a>
                  </span>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{a.slug}</TableCell>
                <TableCell className="font-mono text-xs">{a.clientId}</TableCell>
                <TableCell>
                  <Badge>{a.confidential ? "confidencial" : "público"}</Badge>
                </TableCell>
                <TableCell>
                  {a.requireMfa ? (
                    <Badge tone="info" dot={false}>
                      Exigido
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <LoadMore
          shown={apps.items.length}
          total={apps.total}
          noun="aplicativos"
          hasMore={apps.hasMore}
          busy={apps.loadingMore}
          onMore={apps.loadMore}
        />
      </ListBody>
    </>
  );
}
