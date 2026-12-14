import * as C from "@radix-ui/react-checkbox";
import { cn } from "@/lib/utils";

export const Checkbox = ({ className, ...p }: React.ComponentProps<typeof C.Root>) => (
  <C.Root
    className={cn(
      "size-4 shrink-0 rounded-sm border border-foreground/50 bg-background focus-visible:outline-2 focus-visible:outline-ring data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground disabled:opacity-50",
      className,
    )}
    {...p}
  >
    <C.Indicator className="flex items-center justify-center text-[11px] leading-none">✓</C.Indicator>
  </C.Root>
);
