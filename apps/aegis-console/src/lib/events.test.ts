import { expect, test } from "bun:test";
import { actionsOf, resourceOf, verbOf } from "./events";

test("resource by the longest prefix; verb as a badge", () => {
  expect(resourceOf("org.member.add")?.[1]).toBe("Membro");
  expect(resourceOf("org.update")?.[1]).toBe("Organização");
  expect(resourceOf("nope.x")).toBeNull();
  expect(verbOf("application.unsuspend")).toEqual({ label: "Reativado", tone: "success" });
  expect(verbOf("org.suspend").label).toBe("Suspenso");
  expect(verbOf("permission.delete_many").label).toBe("Excluído");
  expect(verbOf("auth.login_failed").label).toBe("Falhou");
  expect(verbOf("role.permissions.set").label).toBe("Atualizado");
});

test("the Ação filter lists only the resource's own actions (org. does not take org.member.)", () => {
  expect(actionsOf("org.")).not.toContain("org.member.add");
  expect(actionsOf("org.member.")).toContain("org.member.add");
});
