import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** One filter: its key in the query, its options, and what "any" reads as ("Todas as situações"). */
export type FilterField = {
  key: string;
  label: string;
  all: string;
  options: readonly (readonly [string, string])[];
  /** a search box placeholder: the filter becomes a combobox (for lists that grow, like organizations) */
  search?: string;
};
export type Filters = Record<string, string | undefined>;
const ANY = "any";

export const activeCount = (v: Filters) => Object.values(v).filter(Boolean).length;

/**
 * A list's filters, like the audit's: one select per filter in the toolbar, next to the search, each saying what it
 * filters ("Todas as situações"). "Limpar" shows when any is on. Values are only the listed options.
 */
export function FilterMenu({ fields, value, onChange }: { fields: FilterField[]; value: Filters; onChange: (v: Filters) => void }) {
  return (
    <>
      {fields.map((f) =>
        f.search ? (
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
        ) : (
          <Select
            key={f.key}
            value={value[f.key] ?? ANY}
            onValueChange={(v) => onChange({ ...value, [f.key]: v === ANY ? undefined : f.options.find(([k]) => k === v)?.[0] })}
          >
            <SelectTrigger aria-label={f.label} className="h-8 w-auto min-w-40 gap-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{f.all}</SelectItem>
              {f.options.map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ),
      )}
      {activeCount(value) > 0 && (
        <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => onChange({})}>
          <XIcon />
          Limpar
        </Button>
      )}
    </>
  );
}
