import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./command";
import { fieldClass } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboOption = { value: string; label: string; mono?: boolean };

/**
 * A select with a search box: the trigger looks like SelectTrigger, the list filters as you type.
 * `all` is the first item (the "every one" choice), shown in the trigger when nothing else is picked.
 */
export function Combobox({
  value,
  onChange,
  options,
  all,
  label,
  search,
  disabled,
  title,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: ComboOption[];
  all: ComboOption;
  /** the accessible name of the trigger */
  label: string;
  /** the search box placeholder; without it the list has no search box (a short, fixed list) */
  search?: string;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? all;
  const pick = (v: string) => (onChange(v), setOpen(false));
  const item = (o: ComboOption) => (
    <CommandItem key={o.value} value={o.value} keywords={[o.label]} onSelect={() => pick(o.value)}>
      <span className={cn("min-w-0 flex-1 truncate", o.mono && "font-mono text-xs")}>{o.label}</span>
      <CheckIcon className={cn("size-4 shrink-0", o.value === current.value ? "opacity-100" : "opacity-0")} />
    </CommandItem>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={label}
        title={title}
        disabled={disabled}
        className={cn(
          fieldClass,
          "group flex h-9 items-center gap-2 text-left whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-foreground/40 data-[state=open]:ring-3 data-[state=open]:ring-foreground/8",
          className,
        )}
      >
        <span className={cn("min-w-0 truncate", current.mono && "font-mono text-xs")}>{current.label}</span>
        <ChevronDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto min-w-(--radix-popover-trigger-width) p-0">
        <Command defaultValue={current.value}>
          {search && <CommandInput placeholder={search} maxLength={100} className="h-10 text-sm" />}
          <CommandList className="max-h-72">
            <CommandEmpty>Nada encontrado.</CommandEmpty>
            {item(all)}
            {options.map(item)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
