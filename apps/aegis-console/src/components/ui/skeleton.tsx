import { cn } from "@/lib/utils";

export const Skeleton = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div data-slot="skeleton" aria-hidden className={cn("h-3 animate-pulse rounded-md bg-surface-2", className)} {...p} />
);
