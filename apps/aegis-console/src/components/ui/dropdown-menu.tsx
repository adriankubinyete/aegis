import { ChevronRightIcon, CircleIcon } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { useKeyboardRefocus } from "./keyboard-refocus";

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export const DropdownMenuGroup = M.Group;

/** Floating list look shared by menus, selects and popovers. */
export const floatingClass =
  "z-50 overflow-x-hidden overflow-y-auto rounded-[10px] border bg-popover p-1.5 text-popover-foreground shadow-(--elev-pop) data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";
/** One row of a floating list: highlighted (mouse or keyboard) = the hover color. */
export const itemClass =
  "relative flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap outline-none select-none data-[highlighted]:bg-hover data-[highlighted]:text-hover-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

export function DropdownMenuContent({ className, sideOffset = 6, ...rest }: React.ComponentProps<typeof M.Content>) {
  const p = useKeyboardRefocus(rest);
  return (
    <M.Portal>
      <M.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(floatingClass, "max-h-(--radix-dropdown-menu-content-available-height) min-w-50", className)}
        {...p}
      />
    </M.Portal>
  );
}

export function DropdownMenuItem({
  className,
  variant = "default",
  ...p
}: React.ComponentProps<typeof M.Item> & { variant?: "default" | "destructive" }) {
  return (
    <M.Item
      data-slot="dropdown-menu-item"
      data-variant={variant}
      className={cn(
        itemClass,
        variant === "destructive" && "text-destructive data-[highlighted]:bg-destructive/12 data-[highlighted]:text-destructive",
        className,
      )}
      {...p}
    />
  );
}

export const DropdownMenuLabel = ({ className, ...p }: React.ComponentProps<typeof M.Label>) => (
  <M.Label data-slot="dropdown-menu-label" className={cn("px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground", className)} {...p} />
);
export const DropdownMenuSeparator = ({ className, ...p }: React.ComponentProps<typeof M.Separator>) => (
  <M.Separator data-slot="dropdown-menu-separator" className={cn("-mx-1.5 my-1.5 h-px bg-border", className)} {...p} />
);

export const DropdownMenuSub = M.Sub;
export const DropdownMenuRadioGroup = M.RadioGroup;

/** A row that opens a submenu (to the side); the chevron says so. */
export function DropdownMenuSubTrigger({ className, children, ...p }: React.ComponentProps<typeof M.SubTrigger>) {
  return (
    <M.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      className={cn(itemClass, "data-[state=open]:bg-hover data-[state=open]:text-hover-foreground", className)}
      {...p}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-3.5 opacity-70" />
    </M.SubTrigger>
  );
}

export function DropdownMenuSubContent({ className, ...p }: React.ComponentProps<typeof M.SubContent>) {
  return (
    <M.Portal>
      <M.SubContent data-slot="dropdown-menu-sub-content" className={cn(floatingClass, "min-w-44", className)} {...p} />
    </M.Portal>
  );
}

/** One choice of a radio group: the chosen one shows a dot on the left. */
export function DropdownMenuRadioItem({ className, children, ...p }: React.ComponentProps<typeof M.RadioItem>) {
  return (
    <M.RadioItem data-slot="dropdown-menu-radio-item" className={cn(itemClass, "pl-7", className)} {...p}>
      <span className="absolute left-2.5 grid size-3.5 place-items-center">
        <M.ItemIndicator>
          <CircleIcon className="size-2 fill-current" />
        </M.ItemIndicator>
      </span>
      {children}
    </M.RadioItem>
  );
}
