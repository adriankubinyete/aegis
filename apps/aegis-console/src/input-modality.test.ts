import { expect, test } from "bun:test";
import { trackInputModality } from "./input-modality";

test("pointer use hides the focus ring, keyboard use brings it back; modifier keys alone change nothing", () => {
  const listeners: Record<string, ((e: { key?: string }) => void)[]> = {};
  globalThis.window = {
    addEventListener: (t: string, f: (e: { key?: string }) => void) => {
      listeners[t] = [...(listeners[t] ?? []), f];
    },
  } as never;
  const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
  trackInputModality(root);
  const fire = (t: string, key?: string) => {
    for (const f of listeners[t] ?? []) f({ key });
  };
  fire("pointerdown");
  expect(root.dataset.modality).toBe("pointer");
  fire("keydown", "Shift");
  expect(root.dataset.modality).toBe("pointer");
  fire("keydown", "Tab");
  expect(root.dataset.modality).toBe("keyboard");
});
