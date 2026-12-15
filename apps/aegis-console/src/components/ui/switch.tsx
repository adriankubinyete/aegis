import { Switch as S } from "radix-ui";
import { cn } from "@/lib/utils";

export const Switch = ({ className, ...p }: React.ComponentProps<typeof S.Root>) => (
  <S.Root
    data-slot="switch"
    className={cn(
      "inline-flex h-5 w-8.5 shrink-0 items-center rounded-full bg-input p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary",
      className,
    )}
    {...p}
  >
    <S.Thumb className="block size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-3.5" />
  </S.Root>
);
