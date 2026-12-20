import { SearchXIcon } from "lucide-react";
import { useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { ChipInput } from "@/components/chip-input";
import { activeCount, FilterMenu, type Filters } from "@/components/filter-menu";
import { ListCount, LoadMore } from "@/components/load-more";
import { SortHead, useSort } from "@/components/sort-head";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { isRedirectUri, redirectUriProblem } from "@/lib/chips";
import { usePagedList } from "@/lib/paged";
import { usePermissions } from "@/lib/perms";
import { client, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
import {
  Empty,
  ErrorBanner,
  Field,
  FormDialog,
  isForbidden,
  Loading,
  NoAccess,
  PageHeader,
  Secret,
  SwitchRow,
  TextField,
  URI_LIST_ITEMS,
  URI_MAX,
} from "../ui";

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
  const [confidential, setConfidential] = useState(false);
  const [redirects, setRedirects] = useState<string[]>([]);
  const [logout, setLogout] = useState<string[]>([]);
  const [mfa, setMfa] = useState(false);
  const [secret, setSecret] = useState<string>();
  const shown = apps.data;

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
            title="Criar aplicativo"
            submitLabel="Criar"
            submit={async () => {
              const a = await unwrap(
                client.POST("/admin/apps", {
                  body: { slug, name, confidential, redirectUris: redirects, postLogoutRedirectUris: logout, requireMfa: mfa },
                }),
              );
              setSecret(a.clientSecret ?? undefined);
            }}
            onDone={() => (setSlug(""), setName(""), setRedirects([]), setLogout([]), apps.reload())}
          >
            <TextField
              label="Slug"
              name="slug"
              help="Identificador curto e fixo: letras minúsculas, números, - e _, começando por uma letra. Não muda depois."
              required
              maxLength={64}
              pattern="[a-z][a-z0-9_\-]*"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
            <TextField label="Nome" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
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
              help="Para onde o Aegis pode mandar a pessoa depois de sair. Mesmas regras das URIs de redirecionamento."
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
                  placeholder="opcional"
                />
              )}
            </Field>
            <SwitchRow
              label="Cliente confidencial"
              help="Para apps com servidor, que guardam um secret com segurança. Desmarque para apps no navegador ou no celular (cliente público, só PKCE)."
              checked={confidential}
              onChange={setConfidential}
            />
            <SwitchRow
              label="Exigir segundo fator"
              help="Toda entrada neste aplicativo pede uma chave de acesso, além da senha."
              checked={mfa}
              onChange={setMfa}
            />
          </FormDialog>
        )}{" "}
      </PageHeader>
      {secret && <Secret label="Client secret." value={secret} onDismiss={() => setSecret(undefined)} />}
      <ErrorBanner error={apps.error} />
      {/* the search and the filters stay while loading, so a new filter never makes them jump */}
      <TableToolbar>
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
      {apps.loading ? (
        <Loading what="aplicativos" />
      ) : apps.data?.length === 0 && !q.trim() && !activeCount(filters) ? (
        <Empty>Nenhum aplicativo.</Empty>
      ) : shown?.length === 0 ? (
        <Empty icon={<SearchXIcon />}>{q.trim() ? <>Nenhum resultado para “{q}”.</> : "Nada com esses filtros."}</Empty>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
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
        </>
      )}
    </>
  );
}
