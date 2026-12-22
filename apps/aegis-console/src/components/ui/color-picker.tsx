import { HexColorInput, HexColorPicker } from "react-colorful";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Color picker (react-colorful in a shadcn Popover, the usual "shadcn color picker"): a swatch that opens a
 * saturation area, a hue bar and a hex field. Only #rrggbb comes out. cgit squares it through styles.css.
 */
export function ColorPicker({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: escolher cor`}
          className={cn(
            "size-8 shrink-0 cursor-pointer rounded-md border border-input shadow-xs outline-none transition-[border-color,box-shadow] duration-100 hover:border-muted-foreground hover:ring-3 hover:ring-foreground/10 focus-visible:ring-3 focus-visible:ring-foreground/8",
            className,
          )}
          style={{ background: value }}
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-60 gap-3 p-3" data-slot="color-picker">
        <HexColorPicker color={value} onChange={(c) => onChange(c.toLowerCase())} className="color-picker" />
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="size-7 shrink-0 rounded-md border" style={{ background: value }} />
          <span className="text-sm text-muted-foreground">#</span>
          <HexColorInput
            color={value}
            onChange={(c) => onChange(c.toLowerCase())}
            aria-label={`${label} (hex)`}
            maxLength={6}
            className="h-8 w-full min-w-0 rounded-md border border-input bg-card px-2 font-mono text-sm uppercase outline-none focus-visible:border-foreground/40"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
