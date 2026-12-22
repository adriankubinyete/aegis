import {
  ArrowLeftIcon,
  CircleAlertIcon,
  CloudOffIcon,
  CodeXmlIcon,
  CopyIcon,
  InboxIcon,
  Loader2Icon,
  LockIcon,
  NetworkIcon,
  PlusIcon,
  RotateCwIcon,
  SearchXIcon,
  ShieldXIcon,
} from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogTrigger, WIDE_MODAL } from "@/components/ui/dialog";
import { Empty as EmptyBox, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { HelpTip, Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ApiError } from "./api";
import { apiErrorText, browserErrorText, noResponse } from "./api-errors";
import { CopyField } from "./components/copy-button";
import { notify } from "./components/ui/sonner";
import { fieldErrors } from "./field-errors";

const toErrOrNull = (e: unknown) => (e ? toErr(e) : null);

export function toErr(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  // the browser's own words (e.g. "NotAllowedError: ...") go in details: the title is our translation, the cause is there
  const raw = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return new ApiError(browserErrorText(e) ?? (e instanceof Error ? e.message : raw), "client_error", 0, undefined, raw);
}

/** What to do next, by error code (the title already says what went wrong). */
const NEXT: Record<string, string> = {
  conflict: "Mude o valor em conflito e tente de novo.",
  validation_error: "Corrija os campos e envie de novo.",
  forbidden: "Peça acesso a quem administra a organização.",
  unauthorized: "Entre de novo para continuar.",
};

/** The page's main load was refused (403): the whole page becomes this, with a toast. */
export const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403;

/** A full-page state: big icon, a title, one line of help and a way out. */
function PageState({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <EmptyBox className="min-h-[calc(100svh-14rem)] border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle className="text-lg">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <a
          href={import.meta.env.BASE_URL}
          className="inline-flex items-center gap-1.5 text-sm text-link underline-offset-4 hover:underline [&_svg]:size-3.5"
        >
          <ArrowLeftIcon />
          Voltar ao início
        </a>
      </EmptyContent>
    </EmptyBox>
  );
}

export function NoAccess({ what = "esta página" }: { what?: string }) {
  useEffect(() => {
    // one toast even when the effect runs twice (dev) or the page re-renders
    notify("error", "Você não tem permissão para isso.", { id: "no-access", description: `Sua conta não pode ver ${what}.` });
  }, [what]);
  return (
    <PageState icon={<ShieldXIcon />} title="Sem acesso">
      Sua conta não tem permissão para ver {what}. Se precisar, peça acesso a quem administra a organização.
    </PageState>
  );
}

/**
 * A page that could not load at all: nothing else to show, so the error takes the page, centered like a 404. When
 * something is already on screen, an ErrorBanner above it instead.
 */
export function PageError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (!error) return null;
  const e = toErr(error);
  return (
    <>
      <ErrorToast error={error} title={noResponse(e) ? "O servidor não respondeu." : "Não foi possível carregar."} down={noResponse(e)} />
      <EmptyBox className="min-h-[calc(100svh-14rem)] border-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CloudOffIcon />
          </EmptyMedia>
          <EmptyTitle className="text-lg">Eita, que saia justa...</EmptyTitle>
          <EmptyDescription>{noResponse(e) ? "O servidor não respondeu, tente de novo em instantes." : apiErrorText(e)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="default" onClick={onRetry}>
              <RotateCwIcon />
              Tentar de novo
            </Button>
            <Button variant="outline" onClick={() => showDetails?.(e)}>
              <CodeXmlIcon />
              Detalhes
            </Button>
          </div>
        </EmptyContent>
      </EmptyBox>
    </>
  );
}

/** A load that failed: the banner when the page already shows something, the whole page when it shows nothing. */
export const LoadFailed = ({ l, shown }: { l: { error: unknown; loading: boolean; reload: () => void }; shown: boolean }) =>
  shown ? <ErrorBanner error={l.error} onRetry={l.reload} /> : l.loading ? null : <PageError error={l.error} onRetry={l.reload} />;

export const NotFound = () => (
  <PageState icon={<SearchXIcon />} title="Página não encontrada">
    O endereço não existe, ou a página foi removida.
  </PageState>
);

/** STAFF_ALLOWED_IPS refuses this address: nothing in the console would load, so this is all there is. */
export function NetworkRefused({
  ip,
  onRetry,
  checking,
  onSignOut,
  signingOut,
  error,
}: {
  ip: string;
  onRetry: () => void;
  checking: boolean;
  onSignOut: () => void;
  signingOut: boolean;
  /** the retry or the sign-out that failed */
  error: unknown;
}) {
  const [tried, setTried] = useState(false);
  const busy = checking || signingOut;
  const e = !busy && error ? toErr(error) : null;
  return (
    <EmptyBox className="min-h-svh border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <NetworkIcon />
        </EmptyMedia>
        <EmptyTitle className="text-lg">Rede não autorizada</EmptyTitle>
        <EmptyDescription>Conecte-se a uma rede autorizada e tente novamente.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="default"
            disabled={busy}
            onClick={() => {
              setTried(true);
              onRetry();
            }}
          >
            {checking && <Loader2Icon className="animate-spin" />}
            {checking ? "Verificando…" : "Tentar novamente"}
          </Button>
          <Button variant="outline" disabled={busy} onClick={onSignOut}>
            Deslogar
          </Button>
        </div>
        <p role="status" className={cn("text-[13px] text-muted-foreground", !busy && (e || tried) && "text-warn")}>
          {e ? (
            noResponse(e) ? (
              "O servidor não respondeu. Tente novamente em instantes."
            ) : (
              apiErrorText(e)
            )
          ) : tried && !busy ? (
            `Ainda sem acesso pelo IP ${ip}.`
          ) : (
            <>
              Seu IP: <span className="text-foreground tabular-nums">{ip}</span>
            </>
          )}
        </p>
      </EmptyContent>
    </EmptyBox>
  );
}

/** The toast twin of an ErrorBanner: one per kind of error (same code and status), not one per render. */
function ErrorToast({ error, title, down }: { error: unknown; title: string; down: boolean }) {
  useEffect(() => {
    const e = toErr(error);
    const id = `err:${down ? "down" : `${e.status}:${e.code}`}`;
    if (down) notify("warning", title, { id, description: "Servidor indisponível. Tente de novo em instantes." });
    else if (e.status !== 403)
      notifyError(error, title, id); // 403: NoAccess has its own toast
    else notify("error", "Você não tem permissão para isso.", { id: "no-access", description: NEXT.forbidden });
  }, [error, title, down]);
  return null;
}

/**
 * What could not LOAD (a page, a section): the place stays empty, so the banner stays until a reload works.
 * A failed ACTION is a toast (ActionError); inside a modal, FormErrorLine. Never a banner in a modal.
 */
export function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const e = toErr(error);
  const down = noResponse(e);
  // a passing outage (the IdP restarting) is a toast only; the page keeps what it shows. On screen only where nothing
  // could load at all: that place gets onRetry
  if (!onRetry && down) return <ErrorToast error={error} title="O servidor não respondeu." down />;
  // the banner marks the place; the toast (one per kind of error, however many loads failed) says it happened
  return (
    <>
      <ErrorToast error={error} title={down ? "O servidor não respondeu." : "Não foi possível carregar."} down={down} />
      <Alert
        tone={down ? "warning" : "error"}
        title={down ? "O servidor não respondeu." : apiErrorText(e)}
        actions={
          <>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RotateCwIcon />
                Tentar de novo
              </Button>
            )}
            <Tip text="Detalhes técnicos">
              <Button variant="outline" size="icon-sm" className="size-8" aria-label="Detalhes técnicos" onClick={() => showDetails?.(e)}>
                <CodeXmlIcon />
              </Button>
            </Tip>
          </>
        }
      >
        {down ? (e.status === 0 ? apiErrorText(e) : "Servidor indisponível. Tente de novo em instantes.") : NEXT[e.code]}
      </Alert>
    </>
  );
}

/** A failed action: a toast (with "Ver detalhes"); the content on screen is still right. */
export function ActionError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <ErrorToast
      error={error}
      title={noResponse(toErr(error)) ? "O servidor não respondeu." : apiErrorText(toErr(error))}
      down={noResponse(toErr(error))}
    />
  );
}

/**
 * The error inside a modal, above its buttons: one line. Messages a field shows (FormErrors) stay on the field and
 * then nothing shows here, no toast either; anything else is this line plus the toast.
 */
export function FormErrorLine({ error }: { error: unknown }) {
  const fe = useContext(FormErrors);
  if (!error) return null;
  const e = toErr(error);
  const parsed = fieldErrors(e.details);
  const leftover = [...[...parsed.byField].filter(([k]) => !fe?.claimed.has(k)).map(([, m]) => m), ...parsed.rest];
  if (parsed.byField.size > 0 && leftover.length === 0) return null;
  const down = noResponse(e);
  const title = down ? "O servidor não respondeu." : apiErrorText(e);
  return (
    <>
      <ErrorToast error={error} title={title} down={down} />
      <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
        <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">
          {title}
          {leftover.length > 0 && <span className="text-muted-foreground"> {leftover.join(" ")}</span>}
        </span>
      </p>
    </>
  );
}

// ---- error toast + "Ver detalhes" dialog (one host in App, opened from any toast)
let showDetails: ((e: ApiError) => void) | null = null;

/** Error toast in Portuguese; "Ver detalhes" opens the technical details (code, status, request id). */
export function notifyError(error: unknown, title = "Não foi possível concluir.", id?: string | number) {
  const e = toErr(error);
  return notify("error", title, {
    id,
    // the toast's title is often this same text: then it goes once
    description: apiErrorText(e) === title ? undefined : apiErrorText(e),
    action: { label: "Ver detalhes", onClick: () => showDetails?.(e) },
  });
}

/** Mounted once (App): the dialog behind every error toast's "Ver detalhes". */
export function ErrorDetailsHost() {
  const [e, setE] = useState<ApiError | null>(null);
  useEffect(() => {
    showDetails = setE;
    return () => {
      showDetails = null;
    };
  }, []);
  return (
    <Dialog open={e !== null} onOpenChange={(open) => !open && setE(null)}>
      {e && (
        <DialogContent
          title="Detalhes técnicos"
          icon={<CodeXmlIcon />}
          className="w-[min(40rem,calc(100vw-2rem))] max-w-none sm:max-w-none"
        >
          <DialogBody>
            {/* one line: what failed (status and code) and the request id, always in sight and copied with a click */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-destructive-bg px-2.5 py-1.5 font-mono text-xs text-destructive">
                {noResponse(e) ? "sem resposta" : `${e.status} // ${e.code}`}
              </span>
              {e.requestId && (
                <CopyField
                  value={e.requestId}
                  done="ID da requisição copiado."
                  label="Copiar o ID da requisição"
                  className="mx-0 bg-foreground/6 px-2.5 py-1.5 hover:bg-foreground/11"
                />
              )}
            </div>
            <div className="overflow-hidden rounded-lg border">
              <div className="flex items-center justify-between bg-surface-2 px-3 py-2 text-xs text-muted-foreground">
                Resposta da API
                <Button size="sm" variant="ghost" className="-my-1 h-7" onClick={() => copyText(errorJson(e), "Resposta copiada.")}>
                  <CopyIcon />
                  Copiar tudo
                </Button>
              </div>
              <pre className="max-h-72 overflow-auto bg-background/60 px-3 py-2.5 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-foreground/85">
                {errorJson(e)}
              </pre>
            </div>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button>Fechar</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

/** the whole error as the API sent it, for a bug report */
const errorJson = (e: ApiError) =>
  JSON.stringify({ error: e.code, message: e.message, status: e.status, requestId: e.requestId, details: e.details }, null, 2);

const copyText = (text: string, done: string) =>
  navigator.clipboard.writeText(text).then(
    () => notify("success", done),
    () => notify("warning", "Não foi possível copiar.", { description: "Selecione o texto e copie com Ctrl C." }),
  );

/** Loads data on mount / when deps change. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller passes the deps of fn
  const load = useCallback(fn, deps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: n is the reload trigger
  useEffect(() => {
    let live = true;
    setLoading(true);
    load().then(
      (d) => live && (setData(d), setError(undefined), setLoading(false)),
      (e) => live && (setError(e), setLoading(false)),
    );
    return () => {
      live = false;
    };
  }, [load, n]);
  return { data, error, loading, reload: useCallback(() => setN((x) => x + 1), []) };
}

/** Runs a mutation, tracking busy + error. `then` runs on success (usually a reload). */
export function useAct() {
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, then?: () => void) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      then?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, []);
  return { error, busy, run };
}

/**
 * A skeleton in the shape of what is coming (a table, a page header, a few lines), not a "Carregando..." text.
 * It waits 150 ms before showing, so a fast answer never flashes it. Screen readers still hear "Carregando ...".
 */
export function Loading({ what, shape = "table" }: { what: string; shape?: "table" | "page" | "lines" }) {
  return (
    <div role="status" className="animate-enter-late py-2">
      <span className="sr-only">Carregando {what}…</span>
      {shape === "page" ? <PageSkeleton /> : shape === "lines" ? <LinesSkeleton /> : <TableSkeleton />}
    </div>
  );
}
const widths = ["w-2/5", "w-1/4", "w-1/3", "w-1/5"];
function TableSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex gap-6 border-b px-3 py-3">
        {widths.map((w) => (
          <Skeleton key={w} className={cn("h-2.5", w)} />
        ))}
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-6 border-b px-3 py-3 last:border-0">
          <Skeleton className="size-5.5 shrink-0 rounded-md" />
          {widths.map((w) => (
            <Skeleton key={w} className={cn("h-3", w)} />
          ))}
        </div>
      ))}
    </div>
  );
}
function PageSkeleton() {
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-lg" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-3 w-36" />
        </div>
      </div>
      <div className={cn("grid gap-4 p-4 sm:grid-cols-2", cardClass)}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-2">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-3.5 w-3/5" />
          </div>
        ))}
      </div>
      <TableSkeleton />
    </div>
  );
}
function LinesSkeleton() {
  return (
    <div className="grid gap-2.5">
      <Skeleton className="h-3.5 w-1/2" />
      <Skeleton className="h-3.5 w-2/5" />
      <Skeleton className="h-3.5 w-1/3" />
    </div>
  );
}
/** A list's three states: the skeleton while loading, the empty message when there is nothing, else the list. */
export function ListState({
  loading,
  empty,
  what,
  children,
}: {
  loading: boolean;
  empty: ReactNode | false;
  what: string;
  children: ReactNode;
}) {
  if (loading) return <Loading what={what} />;
  if (empty) return <Empty>{empty}</Empty>;
  return <>{children}</>;
}

/**
 * An empty area (no rows yet, no search result): the shadcn Empty in a dashed box, with an icon, the message and, when
 * there is one, the next step (`action`, e.g. the create button) and a `hint`.
 */
export function Empty({
  children,
  icon,
  hint,
  action,
  bare,
}: {
  children: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  /** no dashed box: for a note inside a modal or panel that already frames it */
  bare?: boolean;
}) {
  return (
    <EmptyBox className={bare ? "py-8 md:py-10" : "border py-8 md:py-10"}>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon ?? <InboxIcon />}</EmptyMedia>
        <EmptyTitle className="text-sm font-medium">{children}</EmptyTitle>
        {hint && <EmptyDescription>{hint}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </EmptyBox>
  );
}

/** A list's body: loading, nothing at all (`none`), nothing for this search or these filters, or the rows. */
export function ListBody({
  loading,
  what,
  none,
  count,
  q,
  filtered,
  children,
}: {
  loading: boolean;
  what: string;
  none: string;
  count: number | undefined;
  q: string;
  filtered: boolean;
  children: ReactNode;
}) {
  if (loading) return <Loading what={what} />;
  if (count) return children;
  if (!q.trim() && !filtered) return <Empty>{none}</Empty>;
  return <Empty icon={<SearchXIcon />}>{q.trim() ? <>Nenhum resultado para “{q}”.</> : "Nada com esses filtros."}</Empty>;
}

export const PageTitle = ({ children }: { children: ReactNode }) => <h1 className="mb-4 text-xl font-semibold">{children}</h1>;

/**
 * Every main page starts with this: the title, a one-line description under it, and the page's actions (e.g.
 * "+ Novo …") on the right, aligned with the title and in the small button size (an action never outweighs the title).
 */
export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && (
        <div className="flex min-w-0 items-center gap-2 [&_[data-slot=button]]:h-8 [&_[data-slot=button]]:px-3 [&_[data-slot=button]]:text-[13px]">
          {children}
        </div>
      )}
    </div>
  );
}
/** A page section: its title, and its action (e.g. a create button) on the right of the title. */
/**
 * A page section. Spacing is semantic: the title and its description are one unit (4 px apart), the header sits
 * 16 px above its content, and sections are 40 px apart. `action` (e.g. a create button) goes on the title row.
 */
export const Section = ({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="mt-10 first:mt-0">
    <div className="mb-4 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {children}
  </section>
);

/** Validation errors of the form around (FormDialog); fields register the API keys they show. */
export const FormErrors = createContext<{ error: unknown; claimed: Set<string> } | null>(null);

/** The control props for a field in error: aria-invalid + the message id. */
export interface FieldState {
  invalid: boolean;
  describedBy?: string;
  /** call on every change: the server error of this field is stale once the user edits it */
  onEdit: () => void;
}

/**
 * Label + control. With `name` (the API body key, e.g. "redirectUris"), the field shows its own validation
 * error: red control and the Portuguese message under it; the banner then lists only what no field shows.
 */
export function Field({
  label,
  name,
  help,
  children,
}: {
  label: string;
  name?: string;
  /** a [?] next to the label with this explanation */
  help?: ReactNode;
  children: (id: string, s: FieldState) => ReactNode;
}) {
  const id = `f-${label.replace(/\W+/g, "-").toLowerCase()}`;
  const fe = useContext(FormErrors);
  useEffect(() => {
    if (!fe || !name) return;
    fe.claimed.add(name);
    return () => {
      fe.claimed.delete(name);
    };
  }, [fe, name]);
  // the error the user already edited this field after (its message no longer applies)
  const [editedAfter, setEditedAfter] = useState<unknown>(null);
  const fresh = fe?.error && fe.error !== editedAfter ? fe.error : null;
  const msg = name && fresh ? fieldErrors(toErrOrNull(fresh)?.details).byField.get(name) : undefined;
  const onEdit = () => fe?.error && setEditedAfter(fe.error);
  const errId = `${id}-err`;
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{label}</Label>
        {help && <HelpTip small text={help} label={`Ajuda: ${label}`} />}
      </div>
      {children(id, { invalid: !!msg, describedBy: msg ? errId : undefined, onEdit })}
      {msg && (
        <p id={errId} className="text-xs text-destructive">
          {msg}
        </p>
      )}
    </div>
  );
}

export const TextField = ({ label, help, ...p }: { label: string; help?: ReactNode } & React.ComponentProps<"input">) => (
  <Field label={label} name={p.name} help={help}>
    {(id, s) => (
      <Input
        id={id}
        aria-invalid={s.invalid || undefined}
        aria-describedby={s.describedBy}
        {...p}
        onChange={(e) => {
          s.onEdit();
          p.onChange?.(e);
        }}
      />
    )}
  </Field>
);

/** Shows a secret exactly once with a copy button. */
export function Secret({ label, value, onDismiss }: { label: string; value: string; onDismiss: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="alert" className="my-3 grid gap-2 rounded-md border p-3">
      <p>
        <strong>{label}</strong> Esta é a única vez que ele aparece. Guarde agora.
      </p>
      <Input readOnly aria-label={label} value={value} onFocus={(e) => e.currentTarget.select()} className="font-mono" />
      <div className="flex gap-2">
        <Button
          onClick={() =>
            navigator.clipboard.writeText(value).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? "Copiado" : "Copiar"}
        </Button>
        <Button variant="ghost" onClick={onDismiss}>
          Já guardei
        </Button>
      </div>
    </div>
  );
}

export const when = (iso: string) => new Date(iso).toLocaleString("pt-BR");

/** Dialog with a form; closes on successful submit, shows API errors inline. */
export function FormDialog({
  trigger,
  title,
  description,
  submitLabel = "Salvar",
  create,
  triggerClassName,
  submit,
  onDone,
  children,
  open: openOutside,
  onOpenChange,
  icon,
  subtitle,
  className,
  danger,
  ready = true,
}: {
  /** a destructive action: red icon, red trigger and red submit */
  danger?: boolean;
  /** false keeps the submit off (e.g. until the person types the name) */
  ready?: boolean;
  /** a picture and a short line next to the title */
  icon?: ReactNode;
  subtitle?: string;
  /** e.g. WIDE_MODAL */
  className?: string;
  /** the button that opens it; without one, `open` and `onOpenChange` drive it (e.g. from a menu item) */
  trigger?: string;
  title: string;
  description?: string;
  submitLabel?: string;
  /** a "create" dialog: the trigger is the primary button with a "+" */
  create?: boolean;
  /** extra classes for the trigger button (e.g. full width in a side column) */
  triggerClassName?: string;
  submit: () => Promise<unknown>;
  onDone?: () => void;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openInside, setOpenInside] = useState(false);
  const open = openOutside ?? openInside;
  const setOpen = onOpenChange ?? setOpenInside;
  const act = useAct();
  const [claimed] = useState(() => new Set<string>());
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), act.run(async () => undefined))}>
      {trigger && (
        <DialogTrigger asChild>
          <Button variant={danger ? "danger" : create ? "default" : "outline"} className={triggerClassName}>
            {create && <PlusIcon />}
            {trigger}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        title={title}
        description={description}
        icon={icon}
        subtitle={subtitle}
        tone={danger ? "danger" : undefined}
        className={className ?? WIDE_MODAL}
      >
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            act.run(submit, () => (setOpen(false), onDone?.()));
          }}
        >
          <FormErrors.Provider value={{ error: act.error, claimed }}>
            <DialogBody>
              {children}
              <FormErrorLine error={act.error} />
            </DialogBody>
          </FormErrors.Provider>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant={danger ? "danger" : "default"} disabled={act.busy || !ready}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Labeled checkbox. */
export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="text-sm font-normal text-foreground">
        {label}
      </Label>
    </div>
  );
}

/** up to 20 URIs of up to 2000 characters, one per line (the API's limits) */
/** API limits of a URI list (applications/schemas.ts): 2000 characters per URI, 20 URIs. */
export const URI_MAX = 2000;
export const URI_LIST_ITEMS = 20;
export const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

/** Why a control is locked: a small padlock with the reason on hover (never disable without saying why). */
export function LockedTip({ reason }: { reason: string }) {
  return (
    <Tip text={reason}>
      {/* a button only so the reason is reachable by keyboard too (the tooltip opens on focus) */}
      <button
        type="button"
        aria-label={reason}
        className="inline-grid cursor-help place-items-center rounded text-muted-foreground [&_svg]:size-3.5"
      >
        <LockIcon />
      </button>
    </Tip>
  );
}

export const SwitchRow = ({
  label,
  checked,
  onChange,
  disabled,
  locked,
  help,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** the person may not change it: the switch is disabled and a padlock tells why */
  locked?: string;
  /** a [?] after the label with this explanation */
  help?: ReactNode;
}) => {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} disabled={disabled || !!locked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal text-foreground">
        {label}
      </Label>
      {help && <HelpTip small text={help} label={`Ajuda: ${label}`} />}
      {locked && <LockedTip reason={locked} />}
    </div>
  );
};
