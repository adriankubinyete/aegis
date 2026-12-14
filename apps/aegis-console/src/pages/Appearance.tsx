import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { loadAppearance, saveAppearance } from "../appearance";
import { type Appearance as A, type Base, DEFAULT_APPEARANCE, isDarkOnly, isHex, type Mode, PRESETS, type Style } from "../theme";
import { PageTitle, Section } from "../ui";

const STYLES: { id: Style; label: string; hint: string }[] = [
  { id: "modern", label: "Modern", hint: "rounded, sans-serif" },
  { id: "cgit", label: "cgit", hint: "flat, monospace, striped tables" },
];
const MODES: { id: Mode; label: string }[] = [
  { id: "system", label: "System" },
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
];
const BASE_FIELDS: { key: keyof Base; label: string; hint: string }[] = [
  { key: "bgDark", label: "Dark background", hint: "page background in dark mode; surfaces and stripes come from it" },
  { key: "bgLight", label: "Light background", hint: "page background in light mode" },
  { key: "c30", label: "Secondary", hint: "hover blocks (cgit) and the row tint (modern)" },
  { key: "c10", label: "Accent", hint: "primary button, links, active item" },
];

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1">
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-md border px-3 py-1.5 text-left",
            value === o.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-hover hover:text-hover-foreground",
          )}
        >
          {o.label}
          {o.hint && <span className="block text-xs opacity-80">{o.hint}</span>}
        </button>
      ))}
    </fieldset>
  );
}

/** Color picker + hex field (#rrggbb only; applied on blur or Enter). */
function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => (isHex(text) ? onChange(text.toLowerCase()) : setText(value));
  return (
    <span className="flex items-center gap-2">
      <input
        type="color"
        aria-label={`${label} (picker)`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-10 cursor-pointer border-0 bg-transparent p-0"
      />
      <input
        aria-label={`${label} (hex)`}
        maxLength={7}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        spellCheck={false}
        aria-invalid={!isHex(text)}
        className="h-8 w-24 rounded-md border bg-background px-2 font-mono text-sm aria-invalid:border-destructive"
      />
    </span>
  );
}

const Swatch = ({ color }: { color: string }) => <span aria-hidden="true" className="inline-block size-4" style={{ background: color }} />;

export default function Appearance() {
  const [a, setA] = useState<A>(loadAppearance);
  const update = (next: A) => {
    setA(next);
    saveAppearance(next);
  };
  const set = (patch: Partial<A>) => update({ ...a, ...patch });

  return (
    <>
      <PageTitle>Appearance</PageTitle>
      <p className="text-sm text-muted-foreground">Saved in this browser only. Changes apply at once.</p>

      <Section title="Style">
        <Choice label="Style" value={a.style} options={STYLES} onChange={(style) => set({ style })} />
      </Section>

      <Section title="Mode">
        <Choice label="Color mode" value={a.mode} options={MODES} onChange={(mode) => set({ mode })} />
        {isDarkOnly(a) && <p className="mt-2 text-xs text-muted-foreground">This preset has dark mode only.</p>}
      </Section>

      <Section title="Colors">
        <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={a.preset === p.id}
                onClick={() => set({ preset: p.id, base: p.base })}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left",
                  a.preset === p.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-hover hover:text-hover-foreground",
                )}
              >
                <span className="flex outline outline-1 outline-border">
                  {[p.base.bgDark, p.base.bgLight, p.base.c30, p.base.c10].map((c) => (
                    <Swatch key={c} color={c} />
                  ))}
                </span>
                {p.name}
                {p.id === DEFAULT_APPEARANCE.preset && <span className="text-xs opacity-80">(default)</span>}
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Custom colors">
        <p className="mb-3 text-sm text-muted-foreground">
          Start from a preset and change any of the 4 base colors. Text colors are computed to stay readable.
        </p>
        <div className="grid gap-3">
          {BASE_FIELDS.map((f) => (
            <div key={f.key} className="grid gap-1 sm:grid-cols-[10rem_9rem_1fr] sm:items-center">
              <span>{f.label}</span>
              <ColorInput
                label={f.label}
                value={a.base[f.key]}
                onChange={(hex) => set({ preset: "custom", base: { ...a.base, [f.key]: hex } })}
              />
              <span className="text-xs text-muted-foreground">{f.hint}</span>
            </div>
          ))}
        </div>
      </Section>

      <div className="mt-8">
        <Button onClick={() => update(DEFAULT_APPEARANCE)}>Restore default</Button>
      </div>
    </>
  );
}
