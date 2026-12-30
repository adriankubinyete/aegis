import { expect, test } from "bun:test";
import { formatRecoveryCode, isWholeRecoveryCode } from "../src/static/recovery-code.js";

test("the dashes of a recovery code come by themselves, whatever is typed or pasted", () => {
  const cases = {
    "": "",
    ab12: "AB12",
    ab12c: "AB12-C",
    " ab12 cd34-ef56 ": "AB12-CD34-EF56",
    "AB12-CD34-EF56-GH78": "AB12-CD34-EF56",
    "ab12-": "AB12",
    "3f9a 0c1e b27d 84e0": "3F9A-0C1E-B27D-84E0", // the old hex format, longer
  };
  for (const [typed, shown] of Object.entries(cases)) expect(formatRecoveryCode(typed), typed).toBe(shown);
});

test("a code is sent by itself only when nothing more can follow", () => {
  expect(["AB12-CD34-EF5", "AB12-CD34-EF56", "3F9A-0C1E-B27D-84E0", "AB12-CD34-GH56"].map(isWholeRecoveryCode)).toEqual([
    false,
    false,
    true,
    true,
  ]);
});
