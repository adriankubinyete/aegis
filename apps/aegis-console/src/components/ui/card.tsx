// shadcn/ui Card (new-york-v4), with 16 px padding and a line under the title. From DESIGN.md: no shadow (flat), and a
// real border, not a ring (a ring is a box-shadow, which the cgit style turns off).
import { cn } from "@/lib/utils";

/** The box alone, for a surface that lays out its own content. */
export const cardClass = "rounded-xl border bg-card text-card-foreground";

export const Card = ({ className, ...p }: React.ComponentProps<"section">) => (
  <section data-slot="card" className={cn("flex flex-col", cardClass, className)} {...p} />
);
export const CardHeader = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div data-slot="card-header" className={cn("flex min-h-11 items-center justify-between gap-3 border-b px-4 py-2.5", className)} {...p} />
);
export const CardTitle = ({ className, ...p }: React.ComponentProps<"h2">) => (
  <h2 data-slot="card-title" className={cn("text-sm leading-snug font-semibold", className)} {...p} />
);
export const CardContent = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div data-slot="card-content" className={cn("p-4 text-sm", className)} {...p} />
);

/**
 * Rows inside a card: a line between them, edge to edge, and a hover block. The last one follows the card's bottom
 * corners (12 px less the border); the card itself does not clip, or it would cut the chart's tooltip.
 */
export const cardListClass = "grid grid-cols-1 divide-y [&>:last-child]:overflow-hidden [&>:last-child]:rounded-b-[11px]";
export const cardRowClass = "px-4 py-2.5 text-sm transition-colors duration-100 hover:bg-surface-2";
