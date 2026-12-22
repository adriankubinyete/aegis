import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { Glob } from "bun";

// Rule (CLAUDE.md): every text field a user can type in has a maximum length.
// Scans the console pages and components and the IdP's own pages. Generic wrappers (components/ui, ui.tsx) pass maxLength through.
const FIELD = /<(TextField|ModalField|Input|input|Textarea|textarea|ChipInput)\b([\s\S]*?)\/?>/g;
// a file is bounded by its size where it is read, not by maxLength
const EXEMPT = /type="(color|hidden|checkbox|radio|date|submit|button|file)"|readOnly/;

// a number is bounded by min/max
const bounded = (attrs: string) =>
  EXEMPT.test(attrs) || /max[lL]ength/.test(attrs) || (/type="number"/.test(attrs) && /\bmax=/.test(attrs));

test("every text field has a maxLength", async () => {
  const missing: string[] = [];
  const scan = async (dir: string, pattern: string) => {
    for await (const path of new Glob(pattern).scan(dir)) {
      const f = path.replaceAll("\\", "/");
      if (f.startsWith("components/ui/") || f === "ui.tsx") continue;
      const src = await Bun.file(`${dir}/${f}`).text();
      for (const m of src.matchAll(FIELD)) {
        const attrs = m[2] ?? "";
        if (bounded(attrs)) continue;
        missing.push(`${dir}/${f}:${src.slice(0, m.index).split("\n").length} <${m[1]}`);
      }
    }
  };
  await scan(fileURLToPath(new URL(".", import.meta.url)), "**/*.tsx");
  await scan(fileURLToPath(new URL("../../aegis-idp/src/views", import.meta.url)), "*.eta");
  expect(missing).toEqual([]);
});
