import { CheckIcon, MinusIcon } from "lucide-react";
import { Checkbox as C } from "radix-ui";
import { cn } from "@/lib/utils";

// modern: a check mark on the accent ("indeterminate": a dash); cgit (styles.css): 2px accent border and a filled
// square inside ("indeterminate": a short bar)
export const Checkbox = ({ className, ...p }: React.ComponentProps<typeof C.Root>) => (
  <C.Root
    data-slot="checkbox"
    className={cn(
      "peer group grid size-4.5 shrink-0 place-items-center rounded-[5px] border-[1.5px] border-muted-foreground bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground",
      className,
    )}
    {...p}
  >
    <C.Indicator className="grid place-items-center">
      <CheckIcon className="modern-only size-3 stroke-[3.5] group-data-[state=indeterminate]:hidden" />
      <MinusIcon className="modern-only size-3 stroke-[3.5] group-data-[state=checked]:hidden" />
      <span className="cgit-only size-2 bg-primary group-data-[state=indeterminate]:h-0.5" />
    </C.Indicator>
  </C.Root>
);
