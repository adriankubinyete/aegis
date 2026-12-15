import { RotateCwIcon } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useState } from "react";
import { Alert, AlertDetails, alertButtonClass } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HelpTip } from "@/components/ui/tooltip";
import { ApiError } from "./api";
import { apiErrorText, browserErrorText, noResponse } from "./api-errors";
import { CopyButton } from "./components/copy-button";
import { notify } from "./components/ui/sonner";
import { fieldErrors } from "./field-errors";

const toErrOrNull = (e: unknown) => (e ? toErr(e) : null);

export function toErr(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(browserErrorText(e) ?? (e instanceof Error ? e.message : String(e)), "client_error", 0);
}

/** What to do next, by error code (the title already says what went wrong). */
const NEXT: Record<string, string> = {
  conflict: "Mude o valor em conflito e tente de novo.",
  validation_error: "Corrija os campos e envie de novo.",
  forbidden: "Peça acesso a quem administra a organização.",
  unauthorized: "Entre de novo para continuar.",
};

/**
 * Error banner. Title in Portuguese (apiErrorText), the next step, field details, and the code, status and
 * request id inside "Detalhes técnicos". A 5xx with no API body, or a network failure, shows the yellow
 * "O servidor não respondeu." variant; pass `onRetry` to offer "Tentar de novo".
 */
export function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const [dismissed, setDismissed] = useState<unknown>(null);
  const fe = useContext(FormErrors);
  if (!error || dismissed === error) return null;
  const e = toErr(error);
  const parsed = fieldErrors(e.details);
  const claimed = [...parsed.byField.keys()].filter((k) => fe?.claimed.has(k));
  const leftover = [...[...parsed.byField].filter(([k]) => !fe?.claimed.has(k)).map(([, m]) => m), ...parsed.rest];
  const down = noResponse(e);
  const title = down ? "O servidor não respondeu." : claimed.length > 0 ? "Confira os campos destacados." : apiErrorText(e);
  return (
    <Alert tone={down ? "warning" : "error"} title={title} onClose={down ? undefined : () => setDismissed(error)}>
      {down ? (
        <p className="mt-0.5">{e.status === 0 ? apiErrorText(e) : "O IdP pode estar reiniciando. Tente de novo em instantes."}</p>
      ) : (
        NEXT[e.code] && <p className="mt-0.5">{NEXT[e.code]}</p>
      )}
      {leftover.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {leftover.map((m, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list from one error, never reordered
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
      {down && onRetry && (
        <div className="mt-2.5">
          <Button variant="outline" size="sm" className={alertButtonClass} onClick={onRetry}>
            <RotateCwIcon />
            Tentar de novo
          </Button>
        </div>
      )}
      <TechDetails e={e} down={down} />
    </Alert>
  );
}

// ---- error toast + "Ver detalhes" dialog (one host in App, opened from any toast)
let showDetails: ((e: ApiError) => void) | null = null;

/** Error toast in Portuguese; "Ver detalhes" opens the technical details (code, status, request id). */
export function notifyError(error: unknown, title = "Não foi possível concluir.", id?: string | number) {
  const e = toErr(error);
  return notify("error", title, {
    id,
    description: apiErrorText(e),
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
        <DialogContent title="Detalhes do erro" description={apiErrorText(e)} tone="danger">
          <DialogBody>
            <dl className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1.5 rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] leading-5 [&_dd:has(>button)]:-my-1">
              <TechRows e={e} down={noResponse(e)} />
              {e.message && (
                <>
                  <dt className="text-muted-foreground">Mensagem da API</dt>
                  <dd className="font-mono text-foreground">{e.message}</dd>
                  <dd />
                </>
              )}
            </dl>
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

function TechDetails({ e, down }: { e: ApiError; down: boolean }) {
  return (
    <AlertDetails>
      <TechRows e={e} down={down} />
    </AlertDetails>
  );
}

/** Código / Status / Requisição rows of a `<dl>` (3 columns: term, value, copy). */
function TechRows({ e, down }: { e: ApiError; down: boolean }) {
  const status = down ? (e.status === 0 ? "sem conexão" : `${e.status} (sem resposta da API)`) : String(e.status);
  return (
    <>
      {!down && (
        <>
          <dt className="text-muted-foreground">Código</dt>
          <dd className="font-mono text-foreground">{e.code}</dd>
          <dd />
        </>
      )}
      <dt className="text-muted-foreground">Status</dt>
      <dd className="font-mono text-foreground">{status}</dd>
      <dd />
      {e.requestId && (
        <>
          <dt className="text-muted-foreground">Requisição</dt>
          <dd className="truncate font-mono text-foreground">{e.requestId}</dd>
          <dd>
            <CopyButton value={e.requestId} done="ID da requisição copiado." label="Copiar o ID da requisição" />
          </dd>
        </>
      )}
    </>
  );
}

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

export const Loading = ({ what }: { what: string }) => (
  <p role="status" className="py-4 text-muted-foreground">
    Carregando {what}…
  </p>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-muted-foreground">{children}</p>;

export const PageTitle = ({ children }: { children: ReactNode }) => <h1 className="mb-4 text-xl font-semibold">{children}</h1>;
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8">
    <h2 className="mb-2 text-base font-semibold">{title}</h2>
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
  submit,
  onDone,
  children,
}: {
  trigger: string;
  title: string;
  description?: string;
  submitLabel?: string;
  submit: () => Promise<unknown>;
  onDone?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const act = useAct();
  const [claimed] = useState(() => new Set<string>());
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), act.run(async () => undefined))}>
      <DialogTrigger asChild>
        <Button>{trigger}</Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            act.run(submit, () => (setOpen(false), onDone?.()));
          }}
        >
          <FormErrors.Provider value={{ error: act.error, claimed }}>
            <DialogBody>
              <ErrorBanner error={act.error} />
              {children}
            </DialogBody>
          </FormErrors.Provider>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant="default" disabled={act.busy}>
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

export const SwitchRow = ({
  label,
  checked,
  onChange,
  disabled,
  help,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** a [?] after the label with this explanation */
  help?: ReactNode;
}) => {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal text-foreground">
        {label}
      </Label>
      {help && <HelpTip small text={help} label={`Ajuda: ${label}`} />}
    </div>
  );
};
