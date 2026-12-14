import { expect, test } from "bun:test";
import { Glob } from "bun";

// Rule (CLAUDE.md): every text field a user can type in has a maximum length.
// Scans the console pages and the IdP's own pages. Generic wrappers (components/ui, ui.tsx) pass maxLength through.
const FIELD = /<(TextField|Input|input|Textarea|textarea)\b([\s\S]*?)\/?>/g;
const EXEMPT = /type="(color|hidden|checkbox|radio|date|submit|button)"|readOnly/;

test("every text field has a maxLength", async () => {
  const missing: string[] = [];
  const scan = async (dir: string, pattern: string) => {
    for await (const f of new Glob(pattern).scan(dir)) {
      if (f.startsWith("components/") || f === "ui.tsx") continue;
      const src = await Bun.file(`${dir}/${f}`).text();
      for (const m of src.matchAll(FIELD)) {
        const attrs = m[2] ?? "";
        if (EXEMPT.test(attrs) || /max[lL]ength/.test(attrs)) continue;
        missing.push(`${dir}/${f}:${src.slice(0, m.index).split("\n").length} <${m[1]}`);
      }
    }
  };
  await scan(new URL(".", import.meta.url).pathname, "**/*.tsx");
  await scan(new URL("../../aegis-idp/src/views", import.meta.url).pathname, "*.eta");
  expect(missing).toEqual([]);
});
