import { expect, test } from "bun:test";
import { signedInMessage } from "./flash";

test("a sign-in flash from the IdP pages becomes a toast text; anything unknown is ignored", () => {
  expect(signedInMessage(JSON.stringify({ kind: "signed-in", method: "passkey" }))).toEqual({
    title: "Login feito.",
    description: "Com chave de acesso.",
  });
  expect(signedInMessage(JSON.stringify({ kind: "signed-in", method: "recovery" }))?.description).toContain("Segurança");
  expect(signedInMessage(JSON.stringify({ kind: "signed-in", method: "<img src=x>" }))).toEqual({ title: "Login feito." });
  expect(signedInMessage(JSON.stringify({ kind: "other" }))).toBeNull();
  expect(signedInMessage("not json")).toBeNull();
  expect(signedInMessage(null)).toBeNull();
});
