import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type * as React from "react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import { ptBR } from "react-day-picker/locale";
import { cn } from "@/lib/utils";

/** Month navigation arrows (outside Calendar: a component made inside a render is a new type on every render). */
function Chevron({ orientation, className }: { orientation?: "left" | "right" | "up" | "down"; className?: string }) {
  return orientation === "left" ? (
    <ChevronLeftIcon className={cn("size-4", className)} />
  ) : (
    <ChevronRightIcon className={cn("size-4", className)} />
  );
}

/** shadcn Calendar (react-day-picker 9), pt-BR, styled with the console tokens. cgit squares it through styles.css. */
export function Calendar({ className, classNames, showOutsideDays = true, ...props }: React.ComponentProps<typeof DayPicker>) {
  const d = getDefaultClassNames();
  return (
    <DayPicker
      data-slot="calendar"
      locale={ptBR}
      showOutsideDays={showOutsideDays}
      className={cn("p-3 [--cell:2rem]", className)}
      classNames={{
        root: cn("w-fit", d.root),
        months: cn("relative flex flex-col gap-4 sm:flex-row sm:gap-6", d.months),
        month: cn("flex w-full flex-col gap-3", d.month),
        nav: cn("absolute inset-x-0 top-0 flex items-center justify-between", d.nav),
        button_previous: cn(
          "inline-grid size-(--cell) place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-hover-foreground disabled:opacity-40",
          d.button_previous,
        ),
        button_next: cn(
          "inline-grid size-(--cell) place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-hover-foreground disabled:opacity-40",
          d.button_next,
        ),
        month_caption: cn("flex h-(--cell) items-center justify-center px-(--cell)", d.month_caption),
        caption_label: cn("text-sm font-medium first-letter:uppercase", d.caption_label),
        weekdays: cn("flex", d.weekdays),
        weekday: cn("w-(--cell) text-center text-[11px] font-medium text-muted-foreground uppercase", d.weekday),
        week: cn("mt-1 flex w-full", d.week),
        day: cn("relative size-(--cell) p-0 text-center text-sm", d.day),
        day_button: cn(
          "inline-grid size-(--cell) place-items-center rounded-md tabular-nums hover:bg-hover hover:text-hover-foreground focus-visible:outline-2 focus-visible:outline-ring",
          d.day_button,
        ),
        today: cn("[&>button]:font-semibold [&>button]:text-link", d.today),
        selected: cn(
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground",
          d.selected,
        ),
        // a range: the two ends are like a selected day, the days between get a tint (and no rounded gap between them)
        range_start: cn("rounded-l-md bg-primary/15", d.range_start),
        range_end: cn("rounded-r-md bg-primary/15", d.range_end),
        range_middle: cn(
          "bg-primary/15 [&>button]:rounded-none [&>button]:bg-transparent [&>button]:text-foreground [&>button]:hover:bg-primary/25 [&>button]:hover:text-foreground",
          d.range_middle,
        ),
        outside: cn("text-muted-foreground opacity-50", d.outside),
        disabled: cn("text-muted-foreground opacity-40", d.disabled),
        hidden: cn("invisible", d.hidden),
        ...classNames,
      }}
      components={{ Chevron }}
      {...props}
    />
  );
}
