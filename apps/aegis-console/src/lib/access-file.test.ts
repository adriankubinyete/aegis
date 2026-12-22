import { describe, expect, it } from "bun:test";
import { exportAccess, parseAccess, planImport } from "./access-file";

const perms = [
  { id: "p1", resource: "panel", action: "view" },
  { id: "p2", resource: "users", action: "edit" },
];
const roles = [{ id: "r1", name: "admin", delegable: false, permissionIds: ["p2", "p1"] }];

describe("arquivo de papéis e permissões", () => {
  it("exporta sem o slug e lê de volta igual", () => {
    const file = exportAccess(perms, roles);
    expect(file.roles[0]?.permissions).toEqual(["panel:view", "users:edit"]);
    expect(parseAccess(JSON.stringify(file))).toEqual({
      permissions: [
        { resource: "panel", action: "view" },
        { resource: "users", action: "edit" },
      ],
      roles: [{ name: "admin", delegable: false, permissions: ["panel:view", "users:edit"] }],
    });
  });

  it("recusa o que não é do formato", () => {
    expect(() => parseAccess("{}")).toThrow(/formato/);
    expect(() => parseAccess("nada")).toThrow(/JSON/);
    const base = { format: "aegis.app-access", version: 1 };
    expect(() => parseAccess(JSON.stringify({ ...base, permissions: ["Panel:view"], roles: [] }))).toThrow(/recurso:ação/);
    expect(() => parseAccess(JSON.stringify({ ...base, permissions: ["a:b"], roles: [{ name: "x", permissions: ["a:c"] }] }))).toThrow(
      /não está/,
    );
    expect(() =>
      parseAccess(
        JSON.stringify({
          ...base,
          permissions: [],
          roles: [
            { name: "x", permissions: [] },
            { name: "x", permissions: [] },
          ],
        }),
      ),
    ).toThrow(/duas vezes/);
  });

  it("importar só soma: cria o que falta e acerta os papéis do arquivo", () => {
    const file = parseAccess(
      JSON.stringify({
        format: "aegis.app-access",
        version: 1,
        permissions: ["panel:view", "files:upload"],
        roles: [
          { name: "admin", permissions: ["panel:view"] },
          { name: "agente", permissions: ["files:upload"] },
        ],
      }),
    );
    const plan = planImport(file, perms, roles);
    expect(plan.newPerms).toEqual([{ resource: "files", action: "upload" }]);
    expect(plan.newRoles.map((r) => r.name)).toEqual(["agente"]);
    expect(plan.changedRoles.map((r) => r.name)).toEqual(["admin"]);
    expect(planImport(parseAccess(JSON.stringify(exportAccess(perms, roles))), perms, roles).nothing).toBe(true);
  });
});
