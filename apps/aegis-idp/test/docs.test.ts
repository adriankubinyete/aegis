import { afterAll, beforeAll, expect, test } from "bun:test";
import { docSpecs } from "../src/common/docs";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx;
beforeAll(async () => {
  c = await setup();
});
afterAll(async () => {
  await c.app.close();
});

const ops = (spec: any) =>
  Object.entries(spec.paths).flatMap(([path, item]: [string, any]) =>
    Object.entries(item)
      .filter(([m]) => ["get", "post", "put", "patch", "delete"].includes(m))
      .map(([method, o]: [string, any]) => ({ path, method, o })),
  );

test("/docs lists only integration paths and /docs/admin lists only admin paths", () => {
  const { admin, integration } = docSpecs(c.app);
  const a = Object.keys(admin.paths),
    i = Object.keys(integration.paths);
  expect(a.length).toBeGreaterThan(20);
  expect(i.length).toBeGreaterThan(4);
  expect(a.every((p) => p.startsWith("/admin"))).toBe(true);
  expect(i.some((p) => p.startsWith("/admin"))).toBe(false);
  for (const p of ["/authorize", "/token", "/userinfo", "/jwks.json", "/.well-known/openid-configuration", "/logout"])
    expect(i).toContain(p);
  expect(admin.info.title).toBe("Aegis Management API");
  expect(integration.info.title).toBe("Aegis Integration API");
});

test("every documented route has summary, description, a declared tag and its error responses", () => {
  const { admin, integration } = docSpecs(c.app);
  const declared = new Set([...(admin.tags as any[]), ...(integration.tags as any[])].map((t) => t.name));
  for (const spec of [admin, integration])
    for (const { path, method, o } of ops(spec)) {
      const id = `${method.toUpperCase()} ${path}`;
      expect(o.summary, id).toBeTruthy();
      expect(o.description, id).toContain("Who may call");
      expect(o.tags?.length, id).toBe(1);
      expect(declared.has(o.tags[0]), `${id} tag ${o.tags[0]}`).toBe(true);
      if (o.security) {
        expect(o.responses["401"], id).toBeTruthy();
        expect(o.responses["403"], id).toBeTruthy();
        expect(JSON.stringify(o.responses["403"])).toContain("ErrorResponse");
      }
      if (path.includes("{")) expect(o.responses["400"], id).toBeTruthy();
    }
});

test("admin API documents the required tags, auth schemes and delegation rules", () => {
  const { admin } = docSpecs(c.app);
  const names = (admin.tags as any[]).map((t) => t.name);
  for (const t of ["Organizations", "Users", "Members", "Applications", "Permissions", "Roles", "Entitlements", "Session"])
    expect(names).toContain(t);
  for (const t of admin.tags as any[]) expect(t.description.length).toBeGreaterThan(10);
  const full: any = (c.app as any).swagger();
  expect(Object.keys(full.components.securitySchemes)).toEqual(expect.arrayContaining(["cookieAuth", "csrfHeader"]));
  expect(admin.info.description).toContain("x-csrf-token");
  expect(admin.info.description).toContain("delegable");
});

test("request examples and 409/422 responses are present where they apply", () => {
  const { admin } = docSpecs(c.app);
  const create: any = (admin.paths as any)["/admin/orgs"].post;
  expect(JSON.stringify(create.requestBody)).toContain("Acme");
  expect(create.responses["409"]).toBeTruthy();
  expect((admin.paths as any)["/admin/orgs/{id}/members/{memberId}/apps/{appId}"].put.responses["422"]).toBeTruthy();
  expect((admin.paths as any)["/admin/apps"].post.responses["409"]).toBeTruthy();
});

test("integration docs describe claims, error codes and what is NOT supported", () => {
  const d = docSpecs(c.app).integration.info.description as string;
  for (const s of ["permissions", "auth_time", "amr", "acr", "invalid_grant", "NOT supported", "prompt=login", "max_age"])
    expect(d).toContain(s);
});

test("production serves no documentation pages", async () => {
  const prod = await setup({ NODE_ENV: "production" });
  for (const path of ["/docs", "/docs/", "/docs/admin/", "/docs/openapi.json"])
    expect((await new Client(prod.app).req("GET", path)).statusCode, path).toBe(404);
  await prod.app.close();
});
