import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pager, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar, usePaged } from "@/components/ui/table";
import { client, type Res, unwrap } from "../api";
import { Empty, ErrorBanner, Field, Loading, PageTitle, TextField, useAct, useLoad, when } from "../ui";

type Page = Res<"/admin/audit", "get">;
type Event = Page["items"][number];
/** "any organization" (a Select item cannot have an empty value) */
const ALL = "all";
type Filter = { action?: string; actor?: string; orgId?: string; from?: string; to?: string };

/** The date pickers give a local day ("YYYY-MM-DD"): from = its start, to = its end. */
const day = (d: string, end: boolean) => (d ? new Date(`${d}T${end ? "23:59:59.999" : "00:00:00"}`).toISOString() : undefined);
const fetchPage = (f: Filter, cursor?: string) => unwrap(client.GET("/admin/audit", { params: { query: { ...f, cursor, limit: 50 } } }));

function Filters({ orgs, onApply }: { orgs: { id: string; slug: string }[]; onApply: (f: Filter) => void }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    onApply({
      action: v.action?.trim() || undefined,
      actor: v.actor?.trim() || undefined,
      orgId: v.orgId && v.orgId !== ALL ? v.orgId : undefined,
      from: day(v.from ?? "", false),
      to: day(v.to ?? "", true),
    });
  };
  return (
    <form onSubmit={submit} className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
      <TextField label="Ação começa com" name="action" maxLength={64} placeholder="auth. ou user.suspend" />
      <TextField label="E-mail do autor" name="actor" type="email" maxLength={254} />
      <Field label="Organização">
        {(id) => (
          <Select name="orgId" defaultValue={ALL}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas</SelectItem>
              {orgs.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.slug}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label="De">{(id) => <DatePicker id={id} name="from" />}</Field>
      <Field label="Até">{(id) => <DatePicker id={id} name="to" />}</Field>
      <Button type="submit">Filtrar</Button>
    </form>
  );
}

function Row({ e, org }: { e: Event; org?: string }) {
  const meta = e.metadata && typeof e.metadata === "object" && Object.keys(e.metadata).length ? JSON.stringify(e.metadata) : "";
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">{when(e.at)}</TableCell>
      <TableCell>
        <Badge variant={/failed|reuse|reset|suspend|remove|delete/.test(e.action) ? "destructive" : "outline"}>{e.action}</Badge>
      </TableCell>
      <TableCell>{e.actorEmail ?? (e.actorId ? e.actorId : <span className="text-muted-foreground">sistema</span>)}</TableCell>
      <TableCell>{e.orgId ? (org ?? e.orgId) : ""}</TableCell>
      <TableCell className="break-all">{e.targetType ? `${e.targetType} ${e.targetId ?? ""}` : ""}</TableCell>
      <TableCell className="max-w-xs break-all font-mono text-xs">{meta}</TableCell>
    </TableRow>
  );
}

export default function Audit() {
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs")), []);
  const [filter, setFilter] = useState<Filter>({});
  const first = useLoad(() => fetchPage(filter), [filter]);
  const [more, setMore] = useState<{ items: Event[]; cursor: string | null } | null>(null);
  const act = useAct();
  const items = [...(first.data?.items ?? []), ...(more?.items ?? [])];
  const cursor = more ? more.cursor : (first.data?.nextCursor ?? null);
  const paged = usePaged(items);
  const slugs = Object.fromEntries((orgs.data ?? []).map((o) => [o.id, o.slug]));
  const apply = (f: Filter) => {
    setMore(null);
    setFilter(f);
  };
  const loadMore = () =>
    act.run(async () => {
      if (!cursor) return;
      const p = await fetchPage(filter, cursor);
      setMore((m) => ({ items: [...(m?.items ?? []), ...p.items], cursor: p.nextCursor }));
    });

  return (
    <>
      <PageTitle>Auditoria</PageTitle>
      <p className="mb-4 text-sm text-muted-foreground">
        Eventos do negócio, dos mais recentes aos mais antigos. Secrets e tokens nunca são registrados.
      </p>
      <Filters orgs={orgs.data ?? []} onApply={apply} />
      <ErrorBanner error={first.error} />
      <ErrorBanner error={act.error} />
      {first.loading ? (
        <Loading what="eventos" />
      ) : items.length === 0 ? (
        <Empty>Nenhum evento corresponde a esses filtros.</Empty>
      ) : (
        <>
          <TableToolbar pager={<Pager paged={paged} noun="eventos" />}>
            {cursor && (
              <Button variant="outline" size="sm" disabled={act.busy} onClick={loadMore}>
                {act.busy ? "Carregando…" : "Carregar mais"}
              </Button>
            )}
          </TableToolbar>
          <Table className="min-w-[56rem]">
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Ação</TableHead>
                <TableHead>Autor</TableHead>
                <TableHead>Organização</TableHead>
                <TableHead>Alvo</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.items.map((e) => (
                <Row key={e.id} e={e} org={e.orgId ? slugs[e.orgId] : undefined} />
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </>
  );
}
