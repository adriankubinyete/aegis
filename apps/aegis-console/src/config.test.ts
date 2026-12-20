import { expect, test } from "bun:test";
import { parseConfig } from "./config";

test("without the server's note, one address serves everything", () => {
  for (const raw of [null, undefined, "", "{}"]) expect(parseConfig(raw)).toEqual({ base: "/console/", api: "", auth: "" });
});
test("with it, each thing has its address", () => {
  const c = { base: "/", api: "https://api.aegis.test", auth: "https://auth.aegis.test" };
  expect(parseConfig(JSON.stringify(c))).toEqual(c);
});
