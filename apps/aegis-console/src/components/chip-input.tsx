import { XIcon } from "lucide-react";
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { addChips, splitChips } from "../lib/chips";
import { CopyButton } from "./copy-button";

/**
 * A list of values as removable chips (redirect URIs and the like).
 * - Enter, comma, space or leaving the field turns the typed text into a chip (nothing typed is lost on submit).
 * - Pasting several values (one per line, or comma separated) adds them all; a single value pastes as text.
 * - Backspace on an empty field, or a click on a chip, takes that chip back into the field to edit it.
 * - Copying with nothing selected in the field copies the whole list, one per line; the copy icon does the same.
 */
export function ChipInput({
  id,
  value,
  onChange,
  max,
  maxLength,
  validate,
  placeholder,
  invalid,
  describedBy,
  noun = "item",
  problem,
}: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  /** most chips (the API array .max()) */
  max: number;
  /** most characters per chip (the API string .max()) */
  maxLength: number;
  /** false = the chip is shown in red (the API still decides) */
  validate?: (v: string) => boolean;
  /** why a chip is wrong (null = fine); its first problem is shown under the field */
  problem?: (v: string) => string | null;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  noun?: string;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const full = value.length >= max;
  const badCount = validate ? value.filter((v) => !validate(v)).length : 0;
  const firstProblem = problem ? value.map(problem).find(Boolean) : undefined;
  const hintId = id ? `${id}-chips` : undefined;

  const commit = (text = draft) => {
    const add = splitChips(text);
    if (add.length) onChange(addChips(value, add, max));
    setDraft("");
  };
  const edit = (i: number) => {
    if (draft.trim()) commit();
    setDraft(value[i] ?? "");
    onChange(value.filter((_, j) => j !== i));
    input.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "Enter" || e.key === "," || e.key === " ") && draft.trim()) {
      e.preventDefault();
      commit();
    } else if (e.key === "Backspace" && draft === "" && value.length) {
      e.preventDefault();
      edit(value.length - 1);
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (splitChips(text).length < 2) return; // one value: normal paste into the field
    e.preventDefault();
    commit(`${draft} ${text}`);
  };
  const onCopy = (e: ClipboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd || !value.length) return; // the user selected text: copy that
    e.preventDefault();
    e.clipboardData.setData("text/plain", value.join("\n"));
  };

  return (
    <>
      <div
        data-slot="chip-input"
        aria-invalid={invalid || badCount > 0 || undefined}
        className="flex min-h-9 w-full min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2 py-1.5 text-sm hover:border-muted-foreground focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/35 aria-invalid:border-destructive"
      >
        {value.map((v, i) => {
          const bad = validate ? !validate(v) : false;
          return (
            <span
              key={v}
              data-invalid={bad || undefined}
              className={cn(
                "inline-flex max-w-full items-center gap-1 rounded-full bg-secondary py-0.5 pr-1 pl-2.5 font-mono text-xs",
                bad && "bg-destructive-bg text-destructive",
              )}
            >
              <button
                type="button"
                className="min-w-0 truncate text-left select-text"
                title={bad ? `${v} (inválido)` : `${v} (clique para editar)`}
                onClick={() => edit(i)}
              >
                {v}
              </button>
              <button
                type="button"
                aria-label={`Remover ${v}`}
                className="grid size-4 shrink-0 place-items-center rounded-full opacity-70 hover:bg-foreground/15 hover:opacity-100"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <XIcon className="size-3" />
              </button>
            </span>
          );
        })}
        <input
          ref={input}
          id={id}
          data-chip-draft
          value={draft}
          maxLength={maxLength}
          disabled={full}
          aria-describedby={[describedBy, badCount ? hintId : undefined].filter(Boolean).join(" ") || undefined}
          placeholder={full ? `Máximo de ${max}` : value.length ? "" : placeholder}
          className="h-6 w-24 min-w-24 flex-1 bg-transparent px-1 outline-none focus-visible:outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onCopy={onCopy}
          onBlur={() => draft.trim() && commit()}
        />
        {value.length > 0 && (
          <span className="ml-auto">
            <CopyButton value={value.join("\n")} done="Lista copiada." label={`Copiar todos (${value.length} ${noun})`} />
          </span>
        )}
      </div>
      {badCount > 0 && firstProblem && (
        <p id={hintId} className="text-xs text-destructive">
          {firstProblem}
        </p>
      )}
    </>
  );
}
