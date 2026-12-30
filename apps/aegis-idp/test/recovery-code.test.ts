import { expect, test } from "bun:test";
import { formatRecoveryCode } from "../src/static/recovery-code.js";

test("the dashes of a recovery code come by themselves, whatever is typed or pasted", () => {
  const cases = {
    "": "",
    ab12: "AB12",
    ab12c: "AB12-C",
    " ab12 cd34-ef56 ": "AB12-CD34-EF56",
    "AB12-CD34-EF56-GH78": "AB12-CD34-EF56",
    "ab12-": "AB12",
  };
  for (const [typed, shown] of Object.entries(cases)) expect(formatRecoveryCode(typed), typed).toBe(shown);
});
