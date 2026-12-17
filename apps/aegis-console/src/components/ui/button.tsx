import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

// cgit hover (c30 block, or only an underline on default/danger) lives in styles.css, keyed on data-variant.
export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-medium whitespace-nowrap transition-[background-color,border-color,filter,color] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:brightness-110",
        secondary: "border-border bg-secondary text-secondary-foreground hover:border-muted-foreground",
        outline: "border-border bg-transparent hover:bg-hover hover:text-hover-foreground",
        ghost: "bg-transparent hover:bg-hover hover:text-hover-foreground",
        /** a quiet destructive action (text in the danger color); `danger` is the solid one */
        destructive: "bg-transparent text-destructive hover:bg-hover hover:text-hover-foreground",
        danger: "bg-danger-solid text-danger-solid-foreground hover:bg-danger-solid-hover",
        link: "h-auto! border-0 bg-transparent px-0! text-link underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-2.5 text-xs",
        lg: "h-10 px-5",
        icon: "size-9",
        "icon-sm": "size-7",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}
export function Button({ className, variant, size, asChild, type = "button", ...p }: ButtonProps) {
  const C = asChild ? Slot.Root : "button";
  return (
    <C
      data-slot="button"
      data-variant={variant ?? "outline"}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...p}
    />
  );
}

/** Small square icon button (close ✕, copy, row actions). `label` is required: it is the accessible name. */
export function IconButton({ label, className, type = "button", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      data-slot="icon-button"
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-hover-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4",
        className,
      )}
      {...p}
    />
  );
}
