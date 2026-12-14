import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: "border bg-background hover:bg-hover hover:text-hover-foreground",
        ghost: "hover:bg-hover hover:text-hover-foreground",
        destructive: "text-destructive hover:bg-hover hover:text-hover-foreground",
      },
      size: { default: "h-8 px-3", sm: "h-7 px-2 text-xs" },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> {
  asChild?: boolean;
}
export function Button({ className, variant, size, asChild, type = "button", ...p }: ButtonProps) {
  const C = asChild ? Slot : "button";
  return <C type={asChild ? undefined : type} className={cn(variants({ variant, size }), className)} {...p} />;
}
