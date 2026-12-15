import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { fieldClass } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** "2026-12-14" <-> a local Date (no time zone shift: the day the user picked). */
export const toIsoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromIsoDay = (s: string | undefined): Date | undefined => {
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
};

/**
 * A date field: a button "dd/mm/aaaa" that opens the shadcn Calendar in a popover, with "Limpar" and "Hoje".
 * With `name`, a hidden input carries the day as "YYYY-MM-DD", so FormData keeps working like `<input type="date">`.
 */
export function DatePicker({
  id,
  name,
  value,
  defaultValue,
  onChange,
  placeholder = "dd/mm/aaaa",
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (day: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [own, setOwn] = useState(defaultValue ?? "");
  const day = value ?? own;
  const [open, setOpen] = useState(false);
  const date = fromIsoDay(day);
  const set = (d: string) => {
    if (value === undefined) setOwn(d);
    onChange?.(d);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {name && <input type="hidden" name={name} value={day} />}
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          className={cn(
            fieldClass,
            "h-9 justify-between gap-2 px-3 font-normal hover:bg-card",
            !date && "text-muted-foreground",
            className,
          )}
        >
          {date ? date.toLocaleDateString("pt-BR") : placeholder}
          <CalendarIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          onSelect={(d) => {
            set(d ? toIsoDay(d) : "");
            setOpen(false);
          }}
        />
        <div className="flex justify-between border-t px-3 py-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              set("");
              setOpen(false);
            }}
          >
            Limpar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              set(toIsoDay(new Date()));
              setOpen(false);
            }}
          >
            Hoje
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** "15/12 – 20/12/2026" (the year once when both ends share it). */
function rangeLabel(from?: Date, to?: Date) {
  const full = (d: Date) => d.toLocaleDateString("pt-BR");
  if (!from) return "";
  if (!to) return `A partir de ${full(from)}`;
  if (from.getFullYear() === to.getFullYear())
    return `${from.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} – ${full(to)}`;
  return `${full(from)} – ${full(to)}`;
}

/**
 * A period: one button ("Período", or the chosen days) that opens two months side by side to pick the start and the
 * end. With `nameFrom`/`nameTo`, hidden inputs carry the days as "YYYY-MM-DD" for FormData.
 */
export function DateRangePicker({
  from,
  to,
  onChange,
  nameFrom,
  nameTo,
  placeholder = "Período",
  className,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  nameFrom?: string;
  nameTo?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const start = fromIsoDay(from);
  const end = fromIsoDay(to);
  const label = rangeLabel(start, end);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {nameFrom && <input type="hidden" name={nameFrom} value={from} />}
      {nameTo && <input type="hidden" name={nameTo} value={to} />}
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={label ? `Período: ${label}` : placeholder}
          className={cn(fieldClass, "h-9 justify-start gap-2 px-3 font-normal hover:bg-card", !start && "text-muted-foreground", className)}
        >
          <CalendarIcon className="text-muted-foreground" />
          <span className="truncate">{label || placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={{ from: start, to: end }}
          defaultMonth={start}
          onSelect={(r) => onChange({ from: r?.from ? toIsoDay(r.from) : "", to: r?.to ? toIsoDay(r.to) : "" })}
        />
        <div className="flex justify-between border-t px-3 py-2">
          <Button size="sm" variant="ghost" onClick={() => onChange({ from: "", to: "" })}>
            Limpar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Pronto
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
