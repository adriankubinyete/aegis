import { CheckIcon, CircleXIcon, InfoIcon, LoaderCircleIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { useEffect, useState } from "react";
import { Toaster as Sonner, toast } from "sonner";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

export type ToastTone = "info" | "success" | "warning" | "error" | "loading";

const LOOK: Record<ToastTone, { card: string; icon: string; title: string; tone: string; Icon: React.ElementType }> = {
  info: { card: "bg-card", icon: "bg-info-tint text-link", title: "", tone: "var(--link)", Icon: InfoIcon },
  // the spinner spins in cgit too: the one animation styles.css lets through
  loading: {
    card: "bg-card",
    icon: "bg-surface-2 text-muted-foreground",
    title: "",
    tone: "var(--muted-foreground)",
    Icon: LoaderCircleIcon,
  },
  success: { card: "bg-card", icon: "bg-ok-bg text-ok", title: "", tone: "var(--ok)", Icon: CheckIcon },
  warning: {
    card: "border-warn/40 bg-warn-bg",
    icon: "bg-warn/20 text-warn",
    title: "text-warn",
    tone: "var(--warn)",
    Icon: TriangleAlertIcon,
  },
  error: {
    card: "border-destructive/40 bg-destructive-bg",
    icon: "bg-destructive/20 text-destructive",
    title: "text-destructive",
    tone: "var(--destructive)",
    Icon: CircleXIcon,
  },
};

/** Visible time: 4 s; an error stays until closed. Sonner pauses the timer on hover. */
export const TOAST_MS = 4000;
/** errors stay longer (and pause on hover, like every toast) */
const ERROR_TOAST_MS = 10_000;

export interface NotifyOptions {
  description?: string;
  action?: { label: string; onClick: () => void };
  /** replace the toast with this id in place (a loading toast becoming its result) */
  id?: string | number;
}

function ToastCard({
  id,
  tone,
  title,
  description,
  action,
  ms,
}: { id: string | number; tone: ToastTone; title: string; ms: number } & NotifyOptions) {
  const l = LOOK[tone];
  const tinted = tone === "error" || tone === "warning";
  return (
    <div
      data-slot="toast"
      data-tone={tone}
      style={{ "--tone": l.tone, "--toast-ms": `${ms}ms` } as React.CSSProperties}
      className={cn(
        "relative flex w-[min(92vw,360px)] items-start gap-2.5 rounded-[10px] border px-3 pt-2.75 pb-3.5 shadow-(--elev-toast)",
        l.card,
      )}
    >
      {/* how long until it goes: a 2 px line inside the bottom edge that empties (paused while hovered, like the timer) */}
      {Number.isFinite(ms) && (
        <span aria-hidden className="absolute inset-x-3 bottom-1.5 h-0.5 overflow-hidden rounded-full bg-(--tone)/12">
          <span data-slot="toast-progress" className="block h-full origin-left rounded-full bg-(--tone)/60" />
        </span>
      )}
      <span className={cn("grid size-5.5 shrink-0 place-items-center rounded-md [&_svg]:size-3.5", l.icon)}>
        <l.Icon className={tone === "loading" ? "animate-spin" : undefined} />
      </span>
      <div className="min-w-0 flex-1">
        <b className={cn("block font-semibold", l.title)}>{title}</b>
        {description && <p className={cn("mt-0.5 text-[13px]", tinted ? "text-foreground/85" : "text-muted-foreground")}>{description}</p>}
        {action && (
          <button
            type="button"
            className={cn(
              "mt-1.5 font-medium underline underline-offset-3",
              tinted ? "text-foreground/85 decoration-foreground/40 hover:text-foreground hover:decoration-current" : "text-link",
            )}
            onClick={() => (action.onClick(), toast.dismiss(id))}
          >
            {action.label}
          </button>
        )}
      </div>
      <IconButton
        label="Fechar"
        className={cn("size-6", tinted && "text-(--tone) hover:bg-(--tone)/15 hover:text-(--tone)")}
        onClick={() => toast.dismiss(id)}
      >
        <XIcon />
      </IconButton>
    </div>
  );
}

/** Shows a toast. Text is rendered as text (React escapes it). Errors and loading stay until closed or replaced. */
export function notify(tone: ToastTone, title: string, { id, ...opts }: NotifyOptions = {}) {
  // loading stays until its result replaces it; an error lasts longer than the rest, so there is time to read it
  const duration = tone === "loading" ? Number.POSITIVE_INFINITY : tone === "error" ? ERROR_TOAST_MS : TOAST_MS;
  return toast.custom((tid) => <ToastCard id={tid} tone={tone} title={title} ms={duration} {...opts} />, {
    id,
    duration,
  });
}

/** A loading toast; pass its id to notify(..., { id }) to turn it into the result. */
export const notifyLoading = (title: string, opts: Omit<NotifyOptions, "id" | "action"> = {}) => notify("loading", title, opts);

/** Loading toast while `work` runs, then success, or `onError` (usually notifyError) in the same place. */
export async function notifyPromise<T>(
  work: Promise<T>,
  msg: { loading: string; success: string | ((v: T) => string); onError: (e: unknown, id: string | number) => void },
): Promise<T | undefined> {
  const id = notifyLoading(msg.loading);
  try {
    const v = await work;
    notify("success", typeof msg.success === "function" ? msg.success(v) : msg.success, { id });
    return v;
  } catch (e) {
    msg.onError(e, id);
    return undefined;
  }
}

/** The console style (`data-style` on <html>), following live changes from Aparência or the user menu. */
const readStyle = () => document.documentElement.dataset.style ?? "modern";
function useStyle() {
  const [style, setStyle] = useState(readStyle);
  useEffect(() => {
    const o = new MutationObserver(() => setStyle(readStyle()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-style"] });
    return () => o.disconnect();
  }, []);
  return style;
}

/** One per app, after the dialogs in the tree; its layer sits above modals. cgit lists toasts flat (no stack effect). */
export function Toaster(p: React.ComponentProps<typeof Sonner>) {
  const cgit = useStyle() === "cgit";
  return <Sonner position="bottom-right" gap={8} visibleToasts={5} expand={cgit} containerAriaLabel="Notificações" {...p} />;
}
