import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const f: Record<string, string> = {};
// smallest valid images: only the magic bytes matter to the server
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 2)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBPVP8 "), Buffer.alloc(32, 3)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const b64 = (b: Buffer) => b.toString("base64");

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  const r = await owner.req("POST", "/admin/apps", {
    json: { slug: "iconapp", name: "Icon App", redirectUris: ["http://localhost:4000/cb"] },
  });
  expect(r.statusCode, r.body).toBe(201);
  f.id = r.json().id;
  f.clientId = r.json().clientId;
});
afterAll(async () => {
  await c.app.close();
});

describe("application icon", () => {
  test("no icon at first", async () => {
    expect((await owner.req("GET", `/admin/apps/${f.id}`)).json().iconUrl).toBeNull();
    expect((await new Client(c.app).req("GET", `/apps/${f.clientId}/icon`)).statusCode).toBe(404);
  });

  test("upload PNG, JPEG or WebP: the type comes from the bytes; served publicly with safe headers", async () => {
    for (const [img, type] of [
      [PNG, "image/png"],
      [JPEG, "image/jpeg"],
      [WEBP, "image/webp"],
    ] as const) {
      const r = await owner.req("PUT", `/admin/apps/${f.id}/icon`, { json: { image: b64(img) } });
      expect(r.statusCode, r.body).toBe(200);
      const url: string = r.json().iconUrl;
      expect(url).toStartWith(`/apps/${f.clientId}/icon?v=`);
      const got = await new Client(c.app).req("GET", url);
      expect(got.statusCode).toBe(200);
      expect(got.headers["content-type"]).toBe(type);
      expect(got.headers["x-content-type-options"]).toBe("nosniff");
      expect(got.headers["content-security-policy"]).toContain("default-src 'none'");
      expect(Buffer.from(got.rawPayload).equals(img)).toBe(true);
    }
  });

  test("refuses SVG, unknown bytes, a too-big image, non-base64 and non-staff", async () => {
    const put = (cl: Client, image: string) => cl.req("PUT", `/admin/apps/${f.id}/icon`, { json: { image } });
    expect((await put(owner, b64(SVG))).statusCode).toBe(400);
    expect((await put(owner, b64(Buffer.alloc(64, 7)))).statusCode).toBe(400);
    expect((await put(owner, b64(Buffer.concat([PNG, Buffer.alloc(256 * 1024)])))).statusCode).toBe(400);
    expect((await put(owner, "not base64 !!")).statusCode).toBe(400);
    expect((await put(new Client(c.app), b64(PNG))).statusCode).toBe(401);
  });

  test("the login page shows the icon of the app named in return_to", async () => {
    await owner.req("PUT", `/admin/apps/${f.id}/icon`, { json: { image: b64(PNG) } });
    const rt = encodeURIComponent(`/authorize?response_type=code&client_id=${f.clientId}&scope=openid`);
    const body = (await new Client(c.app).req("GET", `/login?return_to=${rt}`)).body;
    expect(body).toMatch(new RegExp(`<img class="app-icon" src="/apps/${f.clientId}/icon\\?v=\\d+"`));
    expect((await new Client(c.app).req("GET", "/login")).body).not.toContain('class="app-icon"');
  });

  test("remove: gone from the app and from the public URL; both changes are audited", async () => {
    const r = await owner.req("DELETE", `/admin/apps/${f.id}/icon`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().iconUrl).toBeNull();
    expect((await new Client(c.app).req("GET", `/apps/${f.clientId}/icon`)).statusCode).toBe(404);
    const actions = (await owner.req("GET", "/admin/audit?action=application.icon")).json().items.map((e: { action: string }) => e.action);
    expect(actions).toContain("application.icon_update");
    expect(actions).toContain("application.icon_remove");
  });
});
