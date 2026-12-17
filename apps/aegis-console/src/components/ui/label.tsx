import { Label as L } from "radix-ui";
import { cn } from "@/lib/utils";

export const Label = ({ className, ...p }: React.ComponentProps<typeof L.Root>) => (
  <L.Root data-slot="label" className={cn("text-xs font-medium text-muted-foreground", className)} {...p} />
);
