import { CircleHelpIcon } from "lucide-react";
import { Tooltip as T } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "./badge";

export const TooltipProvider = ({ delayDuration = 150, ...p }: React.ComponentProps<typeof T.Provider>) => (
  <T.Provider delayDuration={delayDuration} {...p} />
);
export const Tooltip = T.Root;
export const TooltipTrigger = T.Trigger;

const TONE: Record<Tone, string> = {
  neutral: "border-transparent bg-foreground text-background [--tip-bg:var(--foreground)] [--tip-line:transparent]",
  info: "border-link/45 bg-info-tint text-link [--tip-bg:var(--info-tint)] [--tip-line:color-mix(in_srgb,var(--link)_45%,transparent)]",
  success: "border-ok/40 bg-ok-bg text-ok [--tip-bg:var(--ok-bg)] [--tip-line:color-mix(in_srgb,var(--ok)_40%,transparent)]",
  warning: "border-warn/40 bg-warn-bg text-warn [--tip-bg:var(--warn-bg)] [--tip-line:color-mix(in_srgb,var(--warn)_40%,transparent)]",
  error:
    "border-destructive/40 bg-destructive-bg text-destructive [--tip-bg:var(--destructive-bg)] [--tip-line:color-mix(in_srgb,var(--destructive)_40%,transparent)]",
};

export function TooltipContent({
  className,
  sideOffset = 6,
  tone = "neutral",
  children,
  ...p
}: React.ComponentProps<typeof T.Content> & { tone?: Tone }) {
  return (
    <T.Portal>
      <T.Content
        data-slot="tooltip-content"
        data-tone={tone}
        sideOffset={sideOffset}
        className={cn(
          "z-50 max-w-80 rounded-md border px-2.5 py-1.5 text-xs leading-snug font-medium shadow-(--elev-tip) data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-[state=instant-open]:animate-in data-[state=instant-open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
          TONE[tone],
          className,
        )}
        {...p}
      >
        {children}
        <T.Arrow asChild width={12} height={7}>
          {/* 1px up so it covers the content border; the outline only on the two slanted sides */}
          <svg viewBox="0 0 12 7" className="-mt-px overflow-visible" aria-hidden>
            <path d="M0 0 6 6 12 0Z" fill="var(--tip-bg)" />
            <path d="M0 0 6 6 12 0" fill="none" stroke="var(--tip-line)" strokeWidth="1" />
          </svg>
        </T.Arrow>
      </T.Content>
    </T.Portal>
  );
}

/** Text with a tooltip on hover and keyboard focus. */
export function Tip({
  text,
  tone,
  side,
  children,
}: {
  text: React.ReactNode;
  tone?: Tone;
  side?: React.ComponentProps<typeof T.Content>["side"];
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent tone={tone} side={side}>
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

/** Help icon: "?" in a circle (modern) or "[?]" (cgit), with an info tooltip. */
export function HelpTip({ text, label = "Ajuda", small }: { text: React.ReactNode; label?: string; small?: boolean }) {
  return (
    <Tip text={text} tone="info">
      <button
        type="button"
        data-slot="icon-button"
        aria-label={label}
        className={cn(
          "inline-grid cursor-help place-items-center rounded-full border text-muted-foreground hover:bg-hover hover:text-hover-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [[data-style=cgit]_&]:size-auto [[data-style=cgit]_&]:border-0 [[data-style=cgit]_&]:px-0.5 [[data-style=cgit]_&]:text-link",
          small
            ? "size-4.5 border-0 align-text-bottom font-normal normal-case [[data-style=cgit]_&]:align-baseline [[data-style=cgit]_&]:leading-none"
            : "size-7",
        )}
      >
        <CircleHelpIcon className={cn("modern-only", small ? "size-3.5" : "size-4")} />
        <span className="cgit-only">[?]</span>
      </button>
    </Tip>
  );
}
