import { ExternalLinkIcon, PauseCircleIcon, PlayCircleIcon, SearchXIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { activeCount, FilterMenu, type Filters } from "@/components/filter-menu";
import { ListCount, LoadMore } from "@/components/load-more";
import { OrgDeleteDialog } from "@/components/org-delete";
import { type RowAction, RowActions } from "@/components/row-actions";
import { SortHead, useSort } from "@/components/sort-head";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { orgIcon } from "@/lib/avatar";
import { usePagedList } from "@/lib/paged";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { useOrgScope } from "../org-scope";
import { navigate } from "../router";
import { Empty, ErrorBanner, FormDialog, isForbidden, Loading, NoAccess, PageHeader, TextField, useAct } from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };
const KIND_LABEL: Record<string, string> = { PLATFORM: "Plataforma", CLIENT: "Cliente" };

/** `staff`: only platform staff create orgs (the API refuses everyone else), so only they see the button */
type Org = Res<"/admin/orgs", "get">["items"][number];
/** A client org's ⋯ menu (staff): open it, suspend or reactivate it (suspending asks first), delete it (typed slug). */
function orgRowActions(o: Org, act: ReturnType<typeof useAct>, reload: () => void, onDelete: () => void): RowAction[] {
  const p = { params: { path: { id: o.id } } };
  const suspended = o.status === "SUSPENDED";
  return [
    { label: "Abrir", icon: <ExternalLinkIcon />, onSelect: () => navigate(href("orgs", o.id)) },
    {
      label: suspended ? "Reativar" : "Suspender",
      icon: suspended ? <PlayCircleIcon /> : <PauseCircleIcon />,
      danger: !suspended,
      onSelect: async () => {
        if (
          !suspended &&
          !(await askConfirm(
            `Suspender ${o.name}? Ninguém da organização entra nos aplicativos e as sessões dos membros são encerradas até reativar.`,
          ))
        )
          return;
        act.run(
          () => unwrap(suspended ? client.POST("/admin/orgs/{id}/unsuspend", p) : client.POST("/admin/orgs/{id}/suspend", p)),
          reload,
        );
      },
    },
    { label: "Excluir organização…", icon: <Trash2Icon />, danger: true, onSelect: onDelete },
  ];
}

/** The organizations table: sortable name and slug, kind, status, 2FA, and the staff's ⋯ menu. */
function OrgTable({
  rows,
  sort,
  staff,
  busy,
  actions,
}: {
  rows: Org[];
  sort: ReturnType<typeof useSort<"slug" | "name" | "createdAt">>;
  staff: boolean;
  busy: boolean;
  actions: (o: Org) => RowAction[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortHead field="name" sort={sort}>
            Nome
          </SortHead>
          <SortHead field="slug" sort={sort}>
            Slug
          </SortHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="w-28">
            2º fator{" "}
            <HelpTip
              small
              text="Todo membro precisa entrar com uma chave de acesso em qualquer aplicativo desta organização."
              label="Ajuda: 2º fator"
            />
          </TableHead>
          {staff && (
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((o) => (
          <TableRow key={o.id} href={href("orgs", o.id)}>
            <TableCell>
              <span className="flex items-center gap-2.5">
                <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={22} />
                <a className="font-medium" href={href("orgs", o.id)}>
                  {o.name}
                </a>
              </span>
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">{o.slug}</TableCell>
            <TableCell>{KIND_LABEL[o.kind] ?? o.kind}</TableCell>
            <TableCell>
              <Badge variant={o.status === "ACTIVE" ? "outline" : "destructive"}>{STATUS_LABEL[o.status] ?? o.status}</Badge>
            </TableCell>
            <TableCell>
              {o.requireMfa ? (
                <Badge tone="info" dot={false}>
                  Exigido
                </Badge>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
            {staff && (
              <TableCell>
                {o.kind === "CLIENT" && <RowActions label={`Ações de ${o.name}`} disabled={busy} actions={actions(o)} />}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function Orgs({ staff }: { staff: boolean }) {
  const act = useAct();
  const [deleting, setDeleting] = useState<Org | null>(null);
  const [q, setQ] = useState("");
  // paged by the API; the search runs there too
  const sort = useSort<"slug" | "name" | "createdAt">({ sort: "slug", dir: "asc" }, ["createdAt"]);
  const [filters, setFilters] = useState<Filters>({});
  const scope = useOrgScope();
  const orgs = usePagedList(
    (a) =>
      unwrap(
        client.GET("/admin/orgs", {
          params: {
            query: {
              ...a,
              sort: sort.sort,
              dir: sort.dir,
              orgId: scope ?? undefined, // scoped: just the chosen org, and the total counts only it
              status: filters.status as "ACTIVE" | "SUSPENDED" | undefined,
              kind: filters.kind as "PLATFORM" | "CLIENT" | undefined,
            },
          },
        }),
      ),
    [scope, sort.sort, sort.dir, filters],
    q,
  );
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const shown = orgs.data;

  if (isForbidden(orgs.error)) return <NoAccess what="as organizações" />;
  return (
    <>
      <PageHeader
        title="Organizações"
        description="As empresas que usam o Aegis: os membros, os convites e os aplicativos liberados para cada uma."
      >
        {staff && (
          <FormDialog
            trigger="Nova organização"
            create
            title="Criar organização (somente equipe da plataforma)"
            submitLabel="Criar"
            submit={() => unwrap(client.POST("/admin/orgs", { body: { slug, name } }))}
            onDone={() => (setSlug(""), setName(""), orgs.reload())}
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
          </FormDialog>
        )}
      </PageHeader>
      <ErrorBanner error={orgs.error} />
      {/* the search and the filters stay while loading, so a new filter never makes them jump */}
      <TableToolbar>
        <div className="flex items-center gap-2">
          <SearchInput value={q} onChange={setQ} shortcut placeholder="Buscar organizações..." />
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
              {
                key: "kind",
                label: "Tipo",
                all: "Todos os tipos",
                options: [
                  ["CLIENT", "Cliente"],
                  ["PLATFORM", "Plataforma"],
                ],
              },
            ]}
            value={filters}
            onChange={setFilters}
          />
        </div>
        <ListCount shown={orgs.items.length} total={orgs.total} noun="organizações" />
      </TableToolbar>
      {orgs.loading ? (
        <Loading what="organizações" />
      ) : orgs.data?.length === 0 && !q.trim() && !activeCount(filters) ? (
        <Empty>Nenhuma organização.</Empty>
      ) : shown?.length === 0 ? (
        <Empty icon={<SearchXIcon />}>{q.trim() ? <>Nenhum resultado para “{q}”.</> : "Nada com esses filtros."}</Empty>
      ) : (
        <>
          <OrgTable
            rows={shown ?? []}
            sort={sort}
            staff={staff}
            busy={act.busy}
            actions={(o) => orgRowActions(o, act, orgs.reload, () => setDeleting(o))}
          />
          {deleting && (
            <OrgDeleteDialog
              org={deleting}
              open
              onOpenChange={(o) => !o && setDeleting(null)}
              onDone={() => (setDeleting(null), orgs.reload())}
            />
          )}
          <ErrorBanner error={act.error} />
          <LoadMore
            shown={orgs.items.length}
            total={orgs.total}
            noun="organizações"
            hasMore={orgs.hasMore}
            busy={orgs.loadingMore}
            onMore={orgs.loadMore}
          />
        </>
      )}
    </>
  );
}
