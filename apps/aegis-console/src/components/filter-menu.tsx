import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";

/** One filter: its key in the query, its options, and what "any" reads as ("Todas as situações"). */
export type FilterField = {
  key: string;
  label: string;
  all: string;
  options: readonly (readonly [string, string])[];
  /** a search box placeholder, for lists that grow (organizations); short fixed lists go without */
  search?: string;
};
export type Filters = Record<string, string | undefined>;

/**
 * Only the values the fields offer (the URL is untrusted): an unknown key or value is dropped. A field whose options are
 * still loading (empty) keeps its value.
 */
export const known = (v: Filters, fields: readonly FilterField[]): Filters =>
  Object.fromEntries(
    Object.entries(v).filter(([k, x]) => {
      const f = fields.find((f) => f.key === k);
      return f && (f.options.length === 0 || f.options.some(([o]) => o === x));
    }),
  );
const ANY = "any";

export const activeCount = (v: Filters) => Object.values(v).filter(Boolean).length;

/**
 * A list's filters, like the audit's: one select per filter in the toolbar, next to the search, each saying what it
 * filters ("Todas as situações"). "Limpar" shows when any is on. Values are only the listed options.
 */
export function FilterMenu({ fields, value, onChange }: { fields: FilterField[]; value: Filters; onChange: (v: Filters) => void }) {
  return (
    <>
      {fields.map((f) => (
        <Combobox
          key={f.key}
          label={f.label}
          search={f.search}
          value={value[f.key] ?? ANY}
          onChange={(v) => onChange({ ...value, [f.key]: v === ANY ? undefined : f.options.find(([k]) => k === v)?.[0] })}
          all={{ value: ANY, label: f.all }}
          options={f.options.map(([k, label]) => ({ value: k, label }))}
          className="h-8 w-auto min-w-40"
        />
      ))}
      {activeCount(value) > 0 && (
        <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => onChange({})}>
          <XIcon />
          Limpar
        </Button>
      )}
    </>
  );
}
