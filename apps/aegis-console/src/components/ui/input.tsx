import * as React from "react";
import { cn } from "@/lib/utils";

/** Field look shared by Input, Textarea and SelectTrigger. */
export const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm transition-[border-color,box-shadow] duration-100 placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-destructive";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, ...p }, ref) => (
  <input ref={ref} data-slot="input" className={cn(fieldClass, "h-9 read-only:bg-muted", className)} {...p} />
));
