import { ExternalLinkIcon, PauseCircleIcon, PlayCircleIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { askConfirm } from "@/components/confirm-host";
import { activeCount, FilterMenu, type Filters } from "@/components/filter-menu";
import { ListCount, LoadMore } from "@/components/load-more";
import { OrgDeleteDialog } from "@/components/org-delete";
import { type RowAction, RowActions } from "@/components/row-actions";
import { type BulkAction, BulkActions, SelectAllBox, SelectBox } from "@/components/selection-bar";
import { SortHead, useSort } from "@/components/sort-head";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { HelpTip } from "@/components/ui/tooltip";
import { orgIcon } from "@/lib/avatar";
import { usePagedList } from "@/lib/paged";
import { usePermissions } from "@/lib/perms";
import { type Selection, useSelection } from "@/lib/selection";
import { client, type Res, unwrap } from "../api";
import { href } from "../layout/nav";
import { navigate } from "../router";
import { ActionError, ErrorBanner, FormDialog, isForbidden, ListBody, NoAccess, PageHeader, TextField, useAct } from "../ui";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Ativa", SUSPENDED: "Suspensa" };

type Org = Res<"/admin/orgs", "get">["items"][number];
/** An org's ⋯ menu (orgs:suspend): open it, suspend or reactivate it (suspending asks first), delete it (typed slug). */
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

const ORG_BULK: BulkAction[] = (() => {
  const p = (id: string) => ({ params: { path: { id } } });
  return [
    {
      label: "Suspender",
      icon: <PauseCircleIcon />,
      done: ["suspensa", "suspensas"],
      confirm: {
        title: "Suspender as organizações selecionadas?",
        description: "Ninguém delas entra nos aplicativos e as sessões dos membros são encerradas até reativar.",
      },
      run: (id) => unwrap(client.POST("/admin/orgs/{id}/suspend", p(id))),
    },
    {
      label: "Reativar",
      icon: <PlayCircleIcon />,
      done: ["reativada", "reativadas"],
      run: (id) => unwrap(client.POST("/admin/orgs/{id}/unsuspend", p(id))),
    },
    {
      label: "Excluir",
      icon: <Trash2Icon />,
      done: ["excluída", "excluídas"],
      danger: true,
      confirm: {
        title: "Excluir as organizações selecionadas?",
        description:
          "Os membros, os convites e o acesso aos aplicativos delas são apagados. As pessoas continuam com as contas e as outras organizações. Não dá para desfazer.",
        word: "excluir",
      },
      run: (id) => unwrap(client.DELETE("/admin/orgs/{id}", p(id))),
    },
  ];
})();

/** The organizations table: sortable name and slug, status, 2FA, and the ⋯ menu of who may suspend. */
function OrgTable({
  rows,
  sort,
  manage,
  busy,
  actions,
  sel,
}: {
  sel?: Selection;
  rows: Org[];
  sort: ReturnType<typeof useSort<"slug" | "name" | "createdAt">>;
  manage: boolean;
  busy: boolean;
  actions: (o: Org) => RowAction[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {sel && (
            <TableHead className="w-10">
              <SelectAllBox sel={sel} label="Selecionar todas as organizações da lista" />
            </TableHead>
          )}
          <SortHead field="name" sort={sort}>
            Nome
          </SortHead>
          <SortHead field="slug" sort={sort}>
            Slug
          </SortHead>
          <TableHead>Status</TableHead>
          <TableHead className="w-28">
            2º fator{" "}
            <HelpTip
              small
              text="Todo membro precisa entrar com uma chave de acesso em qualquer aplicativo desta organização."
              label="Ajuda: 2º fator"
            />
          </TableHead>
          {manage && (
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((o) => (
          <TableRow key={o.id} href={href("orgs", o.id)}>
            {sel && (
              <TableCell>
                <SelectBox sel={sel} id={o.id} label={`Selecionar ${o.name}`} />
              </TableCell>
            )}
            <TableCell>
              <span className="flex items-center gap-2.5">
                <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={22} />
                <a className="font-medium" href={href("orgs", o.id)}>
                  {o.name}
                </a>
              </span>
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">{o.slug}</TableCell>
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
            {manage && (
              <TableCell>
                <RowActions label={`Ações de ${o.name}`} disabled={busy} actions={actions(o)} />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function Orgs() {
  const { can } = usePermissions(null);
  const act = useAct();
  const [deleting, setDeleting] = useState<Org | null>(null);
  const [q, setQ] = useState("");
  // paged by the API; the search runs there too
  const sort = useSort<"slug" | "name" | "createdAt">({ sort: "slug", dir: "asc" }, ["createdAt"]);
  const [filters, setFilters] = useState<Filters>({});
  // every org the person can see, whatever is chosen in "Ver como": this is where they find the others
  const orgs = usePagedList(
    (a) =>
      unwrap(
        client.GET("/admin/orgs", {
          params: {
            query: {
              ...a,
              sort: sort.sort,
              dir: sort.dir,
              status: filters.status as "ACTIVE" | "SUSPENDED" | undefined,
            },
          },
        }),
      ),
    [sort.sort, sort.dir, filters],
    q,
  );
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const shown = orgs.data;
  const manage = can("orgs:suspend");
  const sel = useSelection(orgs.items.map((o) => o.id));

  if (isForbidden(orgs.error)) return <NoAccess what="as organizações" />;
  return (
    <>
      <PageHeader
        title="Organizações"
        description="As organizações que usam o Aegis: os membros, os convites e os aplicativos liberados para cada uma."
      >
        {can("orgs:create") && (
          <FormDialog
            trigger="Nova organização"
            create
            title="Criar organização"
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
      <ErrorBanner error={orgs.error} onRetry={orgs.reload} />
      {/* the search and the filters stay while loading, so a new filter never makes them jump */}
      <TableToolbar hidden={sel.count > 0}>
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
            ]}
            value={filters}
            onChange={setFilters}
          />
        </div>
        <ListCount shown={orgs.items.length} total={orgs.total} noun="organizações" />
      </TableToolbar>
      {manage && (
        <BulkActions
          sel={sel}
          noun={["organização", "organizações"]}
          nameOf={(id) => orgs.items.find((o) => o.id === id)?.name ?? id}
          actions={ORG_BULK}
          onDone={orgs.reload}
        />
      )}
      <ListBody
        loading={orgs.loading}
        what="organizações"
        none="Nenhuma organização."
        count={shown?.length}
        q={q}
        filtered={activeCount(filters) > 0}
      >
        <OrgTable
          rows={shown ?? []}
          sort={sort}
          manage={manage}
          sel={manage ? sel : undefined}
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
        <ActionError error={act.error} />
        <LoadMore
          shown={orgs.items.length}
          total={orgs.total}
          noun="organizações"
          hasMore={orgs.hasMore}
          busy={orgs.loadingMore}
          onMore={orgs.loadMore}
        />
      </ListBody>
    </>
  );
}
