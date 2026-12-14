import { type ReactNode, useCallback, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ApiError } from "./api";
import { apiErrorText, browserErrorText } from "./api-errors";

export function toErr(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(browserErrorText(e) ?? (e instanceof Error ? e.message : String(e)), "client_error", 0);
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null;
  const e = toErr(error);
  const det = Array.isArray(e.details) ? (e.details as { path?: unknown; message?: string }[]) : [];
  return (
    <div role="alert" className="my-3 rounded-md border border-destructive/40 p-3 text-destructive">
      <strong>{apiErrorText(e)}</strong> <code className="text-xs">{e.code}</code>
      {det.length > 0 && (
        <ul className="list-disc pl-5">
          {det.map((d, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list from one error, never reordered
            <li key={i}>
              {String(d.path ?? "")}: {d.message}
            </li>
          ))}
        </ul>
      )}
      {e.requestId && <div className="text-xs opacity-70">requisição {e.requestId}</div>}
    </div>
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

export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = `f-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

export const TextField = ({ label, ...p }: { label: string } & React.ComponentProps<"input">) => (
  <Field label={label}>{(id) => <Input id={id} {...p} />}</Field>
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
  submitLabel = "Salvar",
  submit,
  onDone,
  children,
}: {
  trigger: string;
  title: string;
  submitLabel?: string;
  submit: () => Promise<unknown>;
  onDone?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const act = useAct();
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), act.run(async () => undefined))}>
      <DialogTrigger asChild>
        <Button>{trigger}</Button>
      </DialogTrigger>
      <DialogContent title={title}>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            act.run(submit, () => (setOpen(false), onDone?.()));
          }}
        >
          <ErrorBanner error={act.error} />
          {children}
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="ghost">Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant="default" disabled={act.busy}>
              {submitLabel}
            </Button>
          </div>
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
export const URI_LIST_MAX = 20 * 2001;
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
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) => {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal text-foreground">
        {label}
      </Label>
    </div>
  );
};
