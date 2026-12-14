import { cn } from "@/lib/utils";

export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <textarea
    className={cn(
      "min-h-16 w-full rounded-md border bg-background px-2.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring",
      className,
    )}
    {...p}
  />
);
