import { cn } from "@/lib/utils";

export type Tone = "neutral" | "info" | "success" | "warning" | "error";

const TONE: Record<Tone, string> = {
  neutral: "border-transparent bg-secondary text-foreground",
  info: "border-transparent bg-info-tint text-link",
  success: "border-transparent bg-ok-bg text-ok",
  warning: "border-transparent bg-warn-bg text-warn",
  error: "border-transparent bg-destructive-bg text-destructive",
};
/** the variant names pages used before tones existed */
const LEGACY: Record<"outline" | "solid" | "destructive", Tone> = { outline: "neutral", solid: "success", destructive: "error" };

/**
 * Status pill. cgit renders it as `[text]` in the tone color: the brackets are pseudo-elements of the inner span,
 * so the outer element stays free for a tooltip trigger.
 */
export function Badge({
  className,
  tone,
  variant,
  children,
  ...p
}: React.ComponentProps<"span"> & { tone?: Tone; variant?: keyof typeof LEGACY }) {
  const t = tone ?? (variant ? LEGACY[variant] : "neutral");
  return (
    <span
      data-slot="badge"
      data-tone={t}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE[t],
        className,
      )}
      {...p}
    >
      {(t === "success" || t === "warning" || t === "error") && <span aria-hidden className="badge-dot size-1.5 rounded-full bg-current" />}
      <span data-slot="badge-text">{children}</span>
    </span>
  );
}
