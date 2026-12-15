import { cn } from "@/lib/utils";
import { fieldClass } from "./input";

/** Grows only downwards (resize-y), between a minimum and a maximum height. */
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <textarea data-slot="textarea" className={cn(fieldClass, "block max-h-80 min-h-21 resize-y py-2", className)} {...p} />
);
