import { ChevronDownIcon } from "lucide-react";
import { Select as S } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { floatingClass, itemClass } from "./dropdown-menu";
import { fieldClass } from "./input";
import { useKeyboardRefocus } from "./keyboard-refocus";

export const Select = S.Root;
export const SelectGroup = S.Group;
export const SelectValue = S.Value;

export function SelectTrigger({ className, children, ...p }: React.ComponentProps<typeof S.Trigger>) {
  return (
    <S.Trigger
      data-slot="select-trigger"
      className={cn(
        fieldClass,
        "group flex h-9 items-center gap-2 text-left whitespace-nowrap data-[placeholder]:text-muted-foreground data-[state=open]:border-foreground/40 data-[state=open]:ring-3 data-[state=open]:ring-foreground/8 [&>span]:truncate",
        className,
      )}
      {...p}
    >
      {children}
      <S.Icon asChild>
        <ChevronDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </S.Icon>
    </S.Trigger>
  );
}

/** A list below the trigger, at least as wide as it, growing to fit the longest option (text never wraps). */
export function SelectContent({
  className,
  children,
  position = "popper",
  sideOffset = 6,
  ...rest
}: React.ComponentProps<typeof S.Content>) {
  const p = useKeyboardRefocus(rest);
  return (
    <S.Portal>
      <S.Content
        data-slot="select-content"
        position={position}
        sideOffset={sideOffset}
        className={cn(
          floatingClass,
          "max-h-(--radix-select-content-available-height) w-max min-w-(--radix-select-trigger-width)",
          className,
        )}
        {...p}
      >
        <S.Viewport>{children}</S.Viewport>
      </S.Content>
    </S.Portal>
  );
}

/** No check mark on the chosen item: it is shown in the trigger and in bold here. */
export function SelectItem({ className, children, ...p }: React.ComponentProps<typeof S.Item>) {
  return (
    <S.Item data-slot="select-item" className={cn(itemClass, "data-[state=checked]:font-semibold", className)} {...p}>
      <S.ItemText>{children}</S.ItemText>
    </S.Item>
  );
}
