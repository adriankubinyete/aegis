import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, ...p }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-8 w-full min-w-0 rounded-md border bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring read-only:bg-muted",
      className,
    )}
    {...p}
  />
));
