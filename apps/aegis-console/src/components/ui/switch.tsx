import * as S from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export const Switch = ({ className, ...p }: React.ComponentProps<typeof S.Root>) => (
  <S.Root
    className={cn(
      "inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-border p-0.5 focus-visible:outline-2 focus-visible:outline-ring data-[state=checked]:bg-primary disabled:opacity-50",
      className,
    )}
    {...p}
  >
    <S.Thumb className="block size-4 rounded-full bg-background transition-transform data-[state=checked]:translate-x-4" />
  </S.Root>
);
