import { type ReactNode, useEffect, useId, useState } from "react";
import { SettingsGroup, SettingsPage, SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadAppearance, saveAppearance } from "../appearance";
import { type Appearance as A, type Base, DEFAULT_APPEARANCE, isDarkOnly, isHex, type Mode, PRESETS, type Style } from "../theme";

const STYLES: { id: Style; label: string; hint: string }[] = [
  { id: "modern", label: "Modern", hint: "Arredondado, sem serifa." },
  { id: "cgit", label: "cgit", hint: "Plano, monoespaçado, tabelas listradas." },
];
const MODES: { id: Mode; label: string }[] = [
  { id: "system", label: "Sistema" },
  { id: "dark", label: "Escuro" },
  { id: "light", label: "Claro" },
];
const BASE_FIELDS: { key: keyof Base; label: string; hint: string }[] = [
  { key: "bgDark", label: "Fundo escuro", hint: "A página no modo escuro. Superfícies e listras derivam dele." },
  { key: "bgLight", label: "Fundo claro", hint: "A página no modo claro." },
  { key: "c30", label: "Secundária", hint: "Blocos ao passar o mouse (cgit) e o tom das linhas (modern)." },
  { key: "c10", label: "Destaque", hint: "Botão principal, links e item ativo." },
];

/** One of a few known values, on the right of its row. */
function ChoiceRow<T extends string>({
  title,
  hint,
  value,
  options,
  onChange,
}: {
  title: string;
  hint?: string;
  value: T;
  options: { id: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <SettingsRow
      title={title}
      labelFor={id}
      hint={hint}
      action={
        <Select value={value} onValueChange={(v) => onChange(v as T)}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}

/** a theme's name after its four colors */
const ThemeName = ({ base, name }: { base: Base; name: string }) => (
  <span className="flex items-center gap-2.5">
    <span aria-hidden className="flex shrink-0 overflow-hidden rounded-sm outline outline-border">
      {[base.bgDark, base.bgLight, base.c30, base.c10].map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: four fixed places; two may hold the same color
        <span key={i} className="size-3.5" style={{ background: c }} />
      ))}
    </span>
    {name}
  </span>
);

/** Color picker (popover) + hex field (#rrggbb only; the field applies on blur or Enter). */
function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => (isHex(text) ? onChange(text.toLowerCase()) : setText(value));
  return (
    <span className="flex items-center gap-2">
      <ColorPicker label={label} value={value} onChange={onChange} />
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

export default function Appearance() {
  const [a, setA] = useState<A>(loadAppearance);
  const update = (next: A) => {
    setA(next);
    saveAppearance(next);
  };
  const set = (patch: Partial<A>) => update({ ...a, ...patch });

  const known = PRESETS.some((p) => p.id === a.preset);
  const themes = PRESETS.map((p) => ({
    id: p.id,
    label: <ThemeName base={p.base} name={p.id === DEFAULT_APPEARANCE.preset ? `${p.name} (padrão)` : p.name} />,
  }));
  if (!known) themes.push({ id: "custom", label: <ThemeName base={a.base} name="Personalizado" /> });
  const pickTheme = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (p) set({ preset: p.id, base: p.base });
  };

  return (
    <SettingsPage title="Aparência" description="Salva só neste navegador. As mudanças valem na hora.">
      <SettingsGroup title="Interface">
        <ChoiceRow
          title="Estilo"
          hint={STYLES.find((s) => s.id === a.style)?.hint}
          value={a.style}
          options={STYLES}
          onChange={(style) => set({ style })}
        />
        <ChoiceRow
          title="Modo"
          hint={isDarkOnly(a) ? "Este tema só tem modo escuro." : "Claro, escuro ou igual ao do sistema."}
          value={a.mode}
          options={MODES}
          onChange={(mode) => set({ mode })}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Cores"
        description="Escolha um tema ou mude as cores dele. As cores do texto se ajustam para continuarem legíveis."
      >
        <ChoiceRow
          title="Tema"
          hint="As quatro cores de uma vez."
          value={known ? a.preset : "custom"}
          options={themes}
          onChange={pickTheme}
        />
        {BASE_FIELDS.map((f) => (
          <SettingsRow
            key={f.key}
            title={f.label}
            hint={f.hint}
            action={
              <ColorInput
                label={f.label}
                value={a.base[f.key]}
                onChange={(hex) => set({ preset: "custom", base: { ...a.base, [f.key]: hex } })}
              />
            }
          />
        ))}
      </SettingsGroup>

      <div className="mt-6 px-4">
        <Button onClick={() => update(DEFAULT_APPEARANCE)}>Restaurar padrão</Button>
      </div>
    </SettingsPage>
  );
}
