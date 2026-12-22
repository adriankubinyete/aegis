import { ArrowRightIcon, SearchXIcon } from "lucide-react";
import type * as React from "react";
import { useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { Avatar } from "@/components/avatar";
import { CopyField } from "@/components/copy-button";
import { ListCount, LoadMore } from "@/components/load-more";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableToolbar } from "@/components/ui/table";
import { userAvatar } from "@/lib/avatar";
import { actionsOf, actorText, RESOURCES, resourceOf, verbOf } from "@/lib/events";
import { deviceText } from "@/lib/origin";
import { type PagedList, usePagedList } from "@/lib/paged";
import { useDebounced } from "@/lib/search";
import { useUrlState } from "@/lib/url-state";
import { client, type Res, unwrap } from "../api";
import { useOrgScope } from "../org-scope";
import { Empty, ErrorBanner, isForbidden, Loading, NoAccess, PageHeader, useLoad, when } from "../ui";

type Page = Res<"/admin/audit", "get">;
type Event = Page["items"][number];
/** "any" in a Select (an item cannot have an empty value) */
const ALL = "all";
type Filter = { action?: string; actor?: string; orgId?: string; from?: string; to?: string };

/** The period gives local days ("YYYY-MM-DD"): from = its start, to = its end (one day picked: that whole day). */
const day = (d: string, end: boolean) => {
  // the URL is untrusted: anything but a real "YYYY-MM-DD" is no filter (an invalid Date would throw in toISOString)
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T${end ? "23:59:59.999" : "00:00:00"}`) : null;
  return t && !Number.isNaN(t.getTime()) ? t.toISOString() : undefined;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// sent only once it is a whole address: a half-typed one would only come back refused
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** every event, or one application's (its own route: the server fixes the app, a filter cannot widen it) */
const fetchPage = (f: Filter, cursor?: string, appId?: string) =>
  appId
    ? unwrap(client.GET("/admin/apps/{id}/audit", { params: { path: { id: appId }, query: { ...f, cursor, limit: 50 } } }))
    : unwrap(client.GET("/admin/audit", { params: { query: { ...f, cursor, limit: 50 } } }));

/**
 * The filters, in one row and without labels (each control says what it is). They apply by themselves: the selects at
 * once, the email after the typing pauses.
 */
function useFilters(scoped: boolean) {
  const [rawOrg, setOrgId] = useUrlState("org", ALL);
  const [rawResource, setResource] = useUrlState("recurso", ALL);
  const [rawAction, setAction] = useUrlState("acao", ALL);
  // values from the URL count only when they are known: an org id, a resource and an action of the lists
  const orgId = UUID.test(rawOrg) ? rawOrg : ALL;
  const resource = RESOURCES.some(([p]) => p === rawResource) ? rawResource : ALL;
  const action = resource !== ALL && actionsOf(resource).includes(rawAction) ? rawAction : ALL;
  const [actor, setActor] = useUrlState("autor", "", 254);
  const [from, setFrom] = useUrlState("de");
  const [to, setTo] = useUrlState("ate");
  const period = { from: day(from, false) ? from : "", to: day(to, false) ? to : "" };
  const setPeriod = (p: { from: string; to: string }) => (setFrom(p.from), setTo(p.to));
  const typed = useDebounced(actor.trim(), 300);
  const filter: Filter = {
    action: action !== ALL ? action : resource !== ALL ? resource : undefined,
    actor: EMAIL.test(typed) ? typed : undefined,
    orgId: !scoped && orgId !== ALL ? orgId : undefined,
    from: day(period.from, false),
    to: period.from ? day(period.to || period.from, true) : undefined,
  };
  return { filter, orgId, setOrgId, resource, setResource, action, setAction, actor, setActor, period, setPeriod };
}

function Filters({ f, orgs, scoped }: { f: ReturnType<typeof useFilters>; orgs: { id: string; slug: string }[]; scoped: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!scoped && (
        <Combobox
          label="Organização"
          search="Buscar organização..."
          value={f.orgId}
          onChange={f.setOrgId}
          all={{ value: ALL, label: "Todas as organizações" }}
          options={orgs.map((o) => ({ value: o.id, label: o.slug }))}
          className="h-8 w-auto min-w-48"
        />
      )}
      <Combobox
        label="Recurso"
        search="Buscar recurso..."
        value={f.resource}
        onChange={(v) => (f.setResource(v), f.setAction(ALL))}
        all={{ value: ALL, label: "Todos os recursos" }}
        options={RESOURCES.map(([prefix, label]) => ({ value: prefix, label }))}
        className="h-8 w-auto min-w-44"
      />
      <Combobox
        label="Ação"
        search="Buscar ação..."
        value={f.action}
        onChange={f.setAction}
        disabled={f.resource === ALL}
        title={f.resource === ALL ? "Escolha um recurso primeiro" : undefined}
        all={{ value: ALL, label: "Todas as ações" }}
        options={f.resource === ALL ? [] : actionsOf(f.resource).map((a) => ({ value: a, label: a, mono: true }))}
        className="h-8 w-auto min-w-44"
      />
      <DateRangePicker from={f.period.from} to={f.period.to} onChange={f.setPeriod} className="h-8 w-52" />
      <Input
        type="email"
        aria-label="E-mail de quem fez"
        maxLength={254}
        placeholder="E-mail de quem fez"
        value={f.actor}
        onChange={(e) => f.setActor(e.target.value)}
        className="h-8 w-56"
      />
    </div>
  );
}

/** the recorded names as they are (the technical names are what people search and grep for) */
const label = (k: string) => k;

/** Tags: "+" in green for what was added, "−" in red for what was removed, plain otherwise. */
function Tags({ items, kind }: { items: unknown[]; kind?: "added" | "removed" }) {
  if (!items.length) return <span className="text-muted-foreground">nenhum</span>;
  const tone = kind === "added" ? "bg-ok/12 text-ok" : kind === "removed" ? "bg-destructive/12 text-destructive" : "bg-foreground/9";
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {items.map((x) => (
        <code key={String(x)} className={`inline-flex max-w-full gap-1 rounded px-1.5 py-px font-mono text-[11px] ${tone}`}>
          {kind && <span className="shrink-0">{kind === "added" ? "+" : "−"}</span>}
          <span className="min-w-0 break-all">{String(x)}</span>
        </code>
      ))}
    </span>
  );
}

const kindOf = (k: string) => (/added/i.test(k) ? "added" : /removed/i.test(k) ? "removed" : undefined);

/** One recorded value: lists as tags, lists of objects as small blocks, "a → b" as struck-out red to green. */
function Value({ v, k }: { v: unknown; k: string }) {
  if (k === "userAgent" && typeof v === "string")
    return (
      <span className="grid gap-0.5">
        <span>{deviceText(v)}</span>
        <span className="text-xs break-all text-muted-foreground">{v}</span>
      </span>
    );
  if (Array.isArray(v)) {
    if (v.some((x) => x && typeof x === "object")) return <Blocks items={v as Record<string, unknown>[]} />;
    return <Tags items={v} kind={kindOf(k)} />;
  }
  if (v && typeof v === "object" && "from" in v && "to" in v) {
    const c = v as { from: unknown; to: unknown };
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-xs">
        <s className="text-destructive">{String(c.from)}</s>
        <ArrowRightIcon className="size-3 text-muted-foreground" />
        <span className="text-ok">{String(c.to)}</span>
      </span>
    );
  }
  if (v && typeof v === "object") return <Blocks items={[v as Record<string, unknown>]} />;
  if (typeof v === "boolean") return <span>{v ? "sim" : "não"}</span>;
  return <span className="break-all">{String(v)}</span>;
}

/** Objects (e.g. one per role in a matrix save): a block each, titled by its name when it has one. */
function Blocks({ items }: { items: Record<string, unknown>[] }) {
  return (
    <div className="grid gap-2">
      {items.map((o, i) => {
        const title = typeof o.role === "string" ? o.role : typeof o.name === "string" ? o.name : null;
        const rest = Object.entries(o).filter(([k]) => !(title && (k === "role" || k === "name")));
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: one event's static list, never reordered
          <div key={i} className="min-w-0 rounded-md border bg-surface-2/60 px-2.5 py-2">
            {title && <div className="mb-1.5 text-sm font-medium">{title}</div>}
            <div className="grid gap-1.5">
              {rest.map(([k, v]) => (
                <div key={k} className="grid gap-1 text-xs sm:grid-cols-[4.5rem_minmax(0,1fr)]">
                  <span className="font-mono text-muted-foreground">{label(k)}</span>
                  <Value k={k} v={v} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** "Ver": the event in full: what, on what, what it recorded, and its id. */
function EventDetails({ e, org, onClose }: { e: Event; org?: string; onClose: () => void }) {
  const fields = Object.entries((e.metadata as Record<string, unknown> | null) ?? {});
  const resource = resourceOf(e.action)?.[1] ?? e.action;
  const rows: [string, React.ReactNode][] = [
    [
      "action",
      <code key="ev" className="font-mono text-xs">
        {e.action}
      </code>,
    ],
    ...(org ? ([["org", org]] as [string, React.ReactNode][]) : []),
    ...(e.targetType
      ? ([
          [
            "target",
            <span key="t" className="flex min-w-0 flex-wrap items-center gap-x-2">
              <code className="font-mono text-xs">{e.targetType}</code>
              {e.targetId && (
                <CopyField value={e.targetId} done="ID copiado." label="Copiar o ID do alvo" className="text-muted-foreground" />
              )}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ...fields.map(([k, v]) => [label(k), <Value key={k} k={k} v={v} />] as [string, React.ReactNode]),
    ["id", <CopyField key="id" value={e.id} done="ID copiado." label="Copiar o ID do evento" className="text-muted-foreground" />],
  ];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`${resource} · ${verbOf(e.action).label}`}
        description={`${actorText(e)} · ${when(e.at)}`}
        className="w-[min(94vw,760px)]"
      >
        <DialogBody>
          <dl className="divide-y rounded-lg border">
            {rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 px-3 py-2.5 text-sm sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
                <dt className="font-mono text-xs leading-5 text-muted-foreground">{k}</dt>
                <dd className="min-w-0">{v}</dd>
              </div>
            ))}
          </dl>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function Row({ e, onOpen }: { e: Event; onOpen: () => void }) {
  const verb = verbOf(e.action);
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell className="text-center whitespace-nowrap text-muted-foreground tabular-nums">{when(e.at)}</TableCell>
      <TableCell className="text-center">
        {e.actorAppId ? (
          // an application acted, through /v1; the person it did it for goes below
          <span className="inline-flex items-center gap-2.5 text-left">
            <AppIcon id={e.actorAppId} url={null} name={e.actorAppName ?? "?"} size={22} />
            <span className="grid">
              <span className="font-medium">{e.actorAppName ?? "aplicativo excluído"}</span>
              {e.actorEmail && <span className="text-xs text-muted-foreground">a pedido de {e.actorEmail}</span>}
            </span>
          </span>
        ) : e.actorEmail ? (
          <span className="inline-flex items-center gap-2.5 text-left">
            <Avatar
              url={e.actorId ? userAvatar(e.actorId, e.actorAvatarUpdatedAt) : null}
              name={e.actorEmail}
              seed={e.actorId ?? e.actorEmail}
              size={22}
              round
            />
            <span className="font-medium">{e.actorEmail}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">{actorText(e)}</span>
        )}
      </TableCell>
      <TableCell className="text-center">
        <Badge tone={verb.tone} dot={false}>
          {verb.label}
        </Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {resourceOf(e.action)?.[1] ?? e.action}
        <code className="ml-2 font-mono text-xs text-muted-foreground">{e.action}</code>
      </TableCell>
      {/* the table makes a last cell with a button hug the right (row actions): this one is centered on purpose */}
      <TableCell className="w-28! text-center!">
        <button type="button" className="text-link hover:underline" onClick={(ev) => (ev.stopPropagation(), onOpen())}>
          Ver
        </button>
      </TableCell>
    </TableRow>
  );
}

/** The events: skeleton while loading, an empty state, or the table; the next page loads as the end scrolls in. */
function EventList({ list, onOpen }: { list: PagedList<Event>; onOpen: (e: Event) => void }) {
  if (list.loading) return <Loading what="eventos" />;
  if (list.items.length === 0)
    return (
      <Empty icon={<SearchXIcon />} hint="Mude ou limpe os filtros acima.">
        Nenhum evento corresponde a esses filtros.
      </Empty>
    );
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center">Data/Hora</TableHead>
            <TableHead className="text-center">Usuário</TableHead>
            <TableHead className="text-center">Ação</TableHead>
            <TableHead>Recurso</TableHead>
            <TableHead className="w-28! text-center!">Detalhes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.items.map((e) => (
            <Row key={e.id} e={e} onOpen={() => onOpen(e)} />
          ))}
        </TableBody>
      </Table>
      <LoadMore
        shown={list.items.length}
        total={list.total}
        noun="eventos"
        hasMore={list.hasMore}
        busy={list.loadingMore}
        onMore={list.loadMore}
      />
    </>
  );
}

/** The audit page. */
export default function Audit() {
  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Quem fez o quê, quando e em quê. Do mais recente ao mais antigo; secrets e tokens nunca são registrados."
      />
      <AuditEvents />
    </>
  );
}

/** The filters, the events and their details; with `appId`, only that application's (the app page's tab). */
export function AuditEvents({ appId }: { appId?: string }) {
  const orgs = useLoad(() => unwrap(client.GET("/admin/orgs", { params: { query: { limit: 200 } } })).then((p) => p.items), []);
  const scope = useOrgScope();
  const f = useFilters(!!scope);
  // scoped: only the chosen org's events (the org filter is then hidden)
  const filter: Filter = scope ? { ...f.filter, orgId: scope } : f.filter;
  const key = JSON.stringify(filter);
  const list = usePagedList((a) => fetchPage(filter, a.cursor, appId), [key, appId]);
  const [open, setOpen] = useState<Event | null>(null);
  const slugs = Object.fromEntries((orgs.data ?? []).map((o) => [o.id, o.slug]));

  if (isForbidden(list.error)) return <NoAccess what="a auditoria" />;
  return (
    <>
      {/* one line: the filters on the left, how many on the right */}
      <TableToolbar>
        <Filters f={f} orgs={orgs.data ?? []} scoped={!!scope} />
        <ListCount shown={list.items.length} total={list.total} noun="eventos" />
      </TableToolbar>
      <ErrorBanner error={list.error} onRetry={list.reload} />
      <EventList list={list} onOpen={setOpen} />
      {open && <EventDetails e={open} org={open.orgId ? slugs[open.orgId] : undefined} onClose={() => setOpen(null)} />}
    </>
  );
}
