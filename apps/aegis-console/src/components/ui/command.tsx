import { Command as C } from "cmdk";
import { SearchIcon } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { overlayClass } from "./dialog";
import { itemClass } from "./dropdown-menu";

export const Command = ({ className, ...p }: React.ComponentProps<typeof C>) => (
  <C data-slot="command" className={cn("flex h-full w-full flex-col overflow-hidden", className)} {...p} />
);

/** Command palette in a modal: outside click and Esc close it. */
export function CommandDialog({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlayClass} />
        <D.Content
          aria-describedby={undefined}
          className="fixed top-[18vh] left-1/2 z-50 w-[min(92vw,560px)] -translate-x-1/2 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <D.Title className="sr-only">{title}</D.Title>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export const CommandInput = ({ className, ...p }: React.ComponentProps<typeof C.Input>) => (
  <div className="flex items-center gap-2.5 border-b px-4">
    <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
    <C.Input
      data-slot="command-input"
      className={cn("h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground", className)}
      {...p}
    />
  </div>
);
export const CommandList = ({ className, ...p }: React.ComponentProps<typeof C.List>) => (
  <C.List data-slot="command-list" className={cn("max-h-80 overflow-y-auto p-1.5", className)} {...p} />
);
export const CommandEmpty = (p: React.ComponentProps<typeof C.Empty>) => (
  <C.Empty data-slot="command-empty" className="py-7 text-center text-muted-foreground" {...p} />
);
export const CommandGroup = ({ className, ...p }: React.ComponentProps<typeof C.Group>) => (
  <C.Group
    data-slot="command-group"
    className={cn(
      "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground",
      className,
    )}
    {...p}
  />
);
export const CommandItem = ({ className, ...p }: React.ComponentProps<typeof C.Item>) => (
  <C.Item
    data-slot="command-item"
    className={cn(
      itemClass,
      // cmdk writes data-disabled="false" on every item, and itemClass takes the attribute alone as disabled
      "data-[disabled=false]:pointer-events-auto! data-[disabled=false]:opacity-100!",
      "py-2 data-[selected=true]:bg-hover data-[selected=true]:text-hover-foreground [&_svg]:text-muted-foreground",
      className,
    )}
    {...p}
  />
);
export const CommandShortcut = ({ className, ...p }: React.ComponentProps<"span">) => (
  <span className={cn("ml-auto text-xs text-muted-foreground", className)} {...p} />
);

export const CommandSeparator = ({ className, ...p }: React.ComponentProps<typeof C.Separator>) => (
  <C.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...p} />
);
