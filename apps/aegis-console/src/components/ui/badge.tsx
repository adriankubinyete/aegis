import { cn } from "@/lib/utils";

export type Tone = "neutral" | "info" | "success" | "warning" | "error";

const TONE: Record<Tone, string> = {
  // a tint of the text color: shows on white, on dark and on a hovered row (bg-secondary vanished on both)
  neutral: "border-transparent bg-foreground/9 text-foreground",
  info: "border-transparent bg-info-tint text-link",
  success: "border-transparent bg-ok-bg text-ok",
  warning: "border-transparent bg-warn-bg text-warn",
  error: "border-transparent bg-destructive-bg text-destructive",
};
/** the variant names pages used before tones existed */
const LEGACY: Record<"outline" | "solid" | "destructive", Tone> = { outline: "neutral", solid: "success", destructive: "error" };

/**
 * Status pill. cgit renders it as `[text]` in the tone color: the brackets are pseudo-elements of the inner span,
 * so the outer element stays free for a tooltip trigger. The dot marks a state (active, suspended); `dot={false}` for a
 * label that is not a state (an event that happened: "Criado", "Excluído").
 */
export function Badge({
  className,
  tone,
  variant,
  children,
  dot = true,
  ...p
}: React.ComponentProps<"span"> & { tone?: Tone; variant?: keyof typeof LEGACY; dot?: boolean }) {
  const t = tone ?? (variant ? LEGACY[variant] : "neutral");
  return (
    <span
      data-slot="badge"
      data-tone={t}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
        TONE[t],
        className,
      )}
      {...p}
    >
      {dot && (t === "success" || t === "warning" || t === "error") && (
        <span aria-hidden className="badge-dot size-1.5 rounded-full bg-current" />
      )}
      <span data-slot="badge-text">{children}</span>
    </span>
  );
}
