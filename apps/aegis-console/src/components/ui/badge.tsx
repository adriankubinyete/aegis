import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "outline",
  ...p
}: React.ComponentProps<"span"> & { variant?: "outline" | "solid" | "destructive" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium",
        variant === "solid" && "border-transparent bg-primary text-primary-foreground",
        variant === "destructive" && "text-destructive border-destructive/40",
        className,
      )}
      {...p}
    />
  );
}
