import { RadioGroup as R } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

export const RadioGroup = ({ className, ...p }: React.ComponentProps<typeof R.Root>) => (
  <R.Root data-slot="radio-group" className={cn("grid gap-2", className)} {...p} />
);
// modern: a ring in the accent color; cgit (styles.css): square, 2px accent border, a filled square inside
export const RadioGroupItem = ({ className, ...p }: React.ComponentProps<typeof R.Item>) => (
  <R.Item
    data-slot="radio-group-item"
    className={cn(
      "grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px] border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-link",
      className,
    )}
    {...p}
  >
    {/* the link blue: the primary navy is too dark on the dark ground */}
    <R.Indicator className="size-2 rounded-full bg-link" />
  </R.Item>
);
