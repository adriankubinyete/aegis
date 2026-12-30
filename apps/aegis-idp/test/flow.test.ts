import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from "jose";
import { Client, type Ctx, giveAegis, pkce, setup } from "./helpers";

/** enough of a PNG for the check of the first bytes */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]).toString("base64");
let c: Ctx;
const PW = "correct-horse-battery-1";
const CB = "http://localhost:4000/cb";
const BYE = "http://localhost:4000/bye";
const f: Record<string, string> = {}; // fixture ids

let owner: Client, alice: Client, bob: Client, carol: Client, dave: Client;
const newClient = () => new Client(c.app);
const ok = (r: { statusCode: number; body: string }, code = 200) => {
  expect(r.statusCode, r.body).toBe(code);
};

async function mkUser(email: string, orgId: string, role: "OWNER" | "ADMIN" | "MEMBER") {
  const u = await c.services.users.create({ email, name: email.split("@")[0]! });
  await c.services.credentials.setPassword(u.id, PW);
  const m = await c.services.orgs.addMember(orgId, u.id, role);
  f[`${email.split("@")[0]!}User`] = u.id;
  f[email.split("@")[0]!] = m.id;
  return u;
}

/** Runs /authorize with the client's cookie and returns the redirect URL (or the response when not a redirect). */
async function authorize(
  cl: Client,
  o: {
    challenge: string;
    org?: string;
    scope?: string;
    clientId?: string;
    redirect?: string;
    method?: string;
    nonce?: string;
    prompt?: string;
  },
) {
  const q = new URLSearchParams({
    client_id: o.clientId ?? f.clientId!,
    redirect_uri: o.redirect ?? CB,
    response_type: "code",
    scope: o.scope ?? "openid profile email offline_access",
    state: "st8",
    code_challenge: o.challenge,
    code_challenge_method: o.method ?? "S256",
    nonce: o.nonce ?? "n0nce",
  });
  if (o.org) q.set("org", o.org);
  if (o.prompt) q.set("prompt", o.prompt);
  const r = await cl.req("GET", `/authorize?${q}`);
  return { r, url: r.headers.location ? new URL(String(r.headers.location), "http://x") : null };
}
const tokenReq = (code: string, verifier: string, extra: Record<string, string> = {}) =>
  newClient().req("POST", "/token", {
    form: { grant_type: "authorization_code", code, redirect_uri: CB, code_verifier: verifier, client_id: f.clientId!, ...extra },
  });
const refreshReq = (rt: string) =>
  newClient().req("POST", "/token", { form: { grant_type: "refresh_token", refresh_token: rt, client_id: f.clientId! } });

/** Full login -> code -> tokens for a user. */
async function getTokens(cl: Client, org?: string) {
  const { challenge, verifier } = pkce();
  const { url } = await authorize(cl, { challenge, org });
  const code = url!.searchParams.get("code")!;
  const r = await tokenReq(code, verifier);
  ok(r);
  return { ...r.json(), code, verifier };
}
const claims = async (token: string) => {
  const jwks = await newClient().req("GET", "/jwks.json");
  return (await jwtVerify(token, createLocalJWKSet(jwks.json()), { issuer: "https://auth.test" })).payload as Record<string, any>;
};

beforeAll(async () => {
  c = await setup();
  owner = await newClient().login("owner@example.com", "owner-password-123");

  const app = await owner.req("POST", "/admin/apps", {
    json: { slug: "uoe", name: "UOE", redirectUris: [CB], postLogoutRedirectUris: [BYE] },
  });
  ok(app, 201);
  f.appId = app.json().id;
  f.clientId = app.json().clientId;
  const conf = await owner.req("POST", "/admin/apps", { json: { slug: "crm", name: "CRM", confidential: true, redirectUris: [CB] } });
  ok(conf, 201);
  f.confId = conf.json().id;
  f.confClient = conf.json().clientId;
  f.confSecret = conf.json().clientSecret;

  const mkRole = async (name: string, delegable: boolean) => {
    const r = await owner.req("POST", `/admin/apps/${f.appId}/roles`, { json: { name, delegable } });
    ok(r, 201);
    return r.json().id as string;
  };
  f.viewer = await mkRole("viewer", true);
  f.admin = await mkRole("admin", false);
  const mkPerm = async (resource: string, action: string) => {
    const r = await owner.req("POST", `/admin/apps/${f.appId}/permissions`, { json: { resource, action } });
    ok(r, 201);
    return r.json() as { id: string; key: string };
  };
  const read = await mkPerm("users", "read"),
    write = await mkPerm("users", "write");
  expect(write.key).toBe("uoe:users:write");
  for (const [role, perm] of [
    [f.viewer, read.id],
    [f.admin, read.id],
    [f.admin, write.id],
  ] as const)
    ok(await owner.req("PUT", `/admin/roles/${role}/permissions/${perm}`));

  const acme = await owner.req("POST", "/admin/orgs", { json: { slug: "acme", name: "Acme" } });
  ok(acme, 201);
  f.acme = acme.json().id;
  const globex = await owner.req("POST", "/admin/orgs", { json: { slug: "globex", name: "Globex" } });
  ok(globex, 201);
  f.globex = globex.json().id;
  ok(await owner.req("PUT", `/admin/orgs/${f.acme}/apps/${f.appId}`));

  await mkUser("alice@acme.test", f.acme!, "OWNER");
  await mkUser("bob@acme.test", f.acme!, "ADMIN");
  await mkUser("carol@acme.test", f.acme!, "MEMBER");
  await mkUser("dave@globex.test", f.globex!, "OWNER");
  alice = await newClient().login("alice@acme.test", PW);
  bob = await newClient().login("bob@acme.test", PW);
  carol = await newClient().login("carol@acme.test", PW);
  dave = await newClient().login("dave@globex.test", PW);

  ok(await alice.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }));
});
afterAll(async () => {
  await c.app.close();
});

describe("management API: delegation over HTTP", () => {
  test("unauthenticated and missing CSRF are rejected", async () => {
    ok(await newClient().req("GET", "/admin/orgs"), 401);
    const noCsrf = newClient();
    await noCsrf.login("alice@acme.test", PW);
    noCsrf.csrf = "";
    expect((await noCsrf.req("POST", "/admin/orgs", { json: { slug: "zzz", name: "Z" } })).statusCode).toBe(403);
  });
  test("responses use the uniform error shape without stack traces", async () => {
    const r = await alice.req("POST", "/admin/orgs", { json: { slug: "zzz", name: "Z" } });
    ok(r, 403);
    expect(Object.keys(r.json().error).sort()).toEqual(["code", "message", "requestId"]);
    expect(r.body).not.toMatch(/at .*\.ts/);
  });
  test("org ADMIN can assign delegable roles but not non-delegable ones", async () => {
    ok(await bob.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }));
    ok(await bob.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer, f.admin] } }), 403);
  });
  test("org ADMIN cannot touch an OWNER or change org roles; MEMBER cannot do anything", async () => {
    ok(await bob.req("PUT", `/admin/orgs/${f.acme}/members/${f.alice}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }), 403);
    ok(await bob.req("PATCH", `/admin/orgs/${f.acme}/members/${f.carol}`, { json: { orgRole: "ADMIN" } }), 403);
    ok(await bob.req("POST", `/admin/orgs/${f.acme}/members/${f.alice}/suspend`), 403);
    ok(await carol.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }), 403);
  });
  test("last-owner protection", async () => {
    ok(await alice.req("PATCH", `/admin/orgs/${f.acme}/members/${f.alice}`, { json: { orgRole: "ADMIN" } }), 403);
    ok(await alice.req("POST", `/admin/orgs/${f.acme}/members/${f.alice}/suspend`), 403);
    ok(await alice.req("DELETE", `/admin/orgs/${f.acme}/members/${f.alice}`), 403);
  });
  test("strict tenant isolation: another org's owner sees 404s", async () => {
    ok(await dave.req("GET", `/admin/orgs/${f.acme}`), 404);
    ok(await dave.req("GET", `/admin/orgs/${f.acme}/members`), 404);
    ok(await dave.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [] } }), 403);
    ok(await dave.req("POST", `/admin/orgs/${f.acme}/invitations`, { json: { email: "x@y.test" } }), 403);
    // acme member id used inside globex's URL must not resolve
    ok(await dave.req("PUT", `/admin/orgs/${f.globex}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [] } }), 404);
  });
  test("an org cannot be given roles for an app it is not entitled to", async () => {
    ok(await dave.req("PUT", `/admin/orgs/${f.globex}/members/${f.dave}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }), 403);
  });
  test("only people with access to Aegis create orgs/apps/roles and entitlements", async () => {
    ok(await alice.req("POST", "/admin/apps", { json: { slug: "evil", name: "E", redirectUris: [CB] } }), 403);
    ok(await alice.req("PUT", `/admin/orgs/${f.acme}/apps/${f.appId}`), 403);
    ok(await alice.req("POST", `/admin/apps/${f.appId}/roles`, { json: { name: "root" } }), 403);
  });
  test("app slug cannot be changed and permission segments are validated", async () => {
    ok(await owner.req("PATCH", `/admin/apps/${f.appId}`, { json: { slug: "other" } }), 400);
    ok(await owner.req("POST", `/admin/apps/${f.appId}/permissions`, { json: { resource: "Bad Resource", action: "read" } }), 400);
  });
  test("direct permission grants: OWNER/staff only, in the token, flagged on the member, readable audit", async () => {
    await mkUser("gina@acme.test", f.acme!, "MEMBER");
    const perm = (
      await owner.req("POST", `/admin/apps/${f.appId}/permissions`, { json: { resource: "files", action: "download" } })
    ).json();
    const url = `/admin/orgs/${f.acme}/members/${f.gina}/apps/${f.appId}/permissions`;
    const put = (cl: Client, permissionIds: string[]) => cl.req("PUT", url, { json: { permissionIds } });

    ok(await put(bob, [perm.id]), 403); // org ADMIN: a single permission has no "delegable"
    ok(await put(dave, [perm.id]), 404); // another org's owner
    const other = (await owner.req("POST", `/admin/apps/${f.confId}/permissions`, { json: { resource: "files", action: "zap" } })).json();
    ok(await put(alice, [other.id]), 422);

    const r = await put(alice, [perm.id]);
    ok(r);
    expect(r.json()).toEqual({ added: ["uoe:files:download"], removed: [], now: ["uoe:files:download"] });
    expect((await c.services.authz.claimsFor(f.gina!, { id: f.appId!, slug: "uoe" }))?.permissions).toContain("uoe:files:download");
    const members = (await alice.req("GET", `/admin/orgs/${f.acme}/members`)).json().items as { id: string; customAccess?: boolean }[];
    expect(members.find((m) => m.id === f.gina)?.customAccess).toBe(true);
    expect(members.find((m) => m.id === f.carol)?.customAccess).toBe(false);
    const access = (await alice.req("GET", `/admin/orgs/${f.acme}/members/${f.gina}/apps`)).json();
    expect(access).toEqual([
      { applicationId: f.appId, everyone: false, suspendedByApp: false, direct: true, roleIds: [], permissionIds: [perm.id], groups: [] },
    ]);

    ok(await put(alice, [perm.id])); // no change: no event
    ok(await put(alice, []));
    const events = (await owner.req("GET", "/admin/audit?action=app_access.grants.set")).json().items as {
      actorEmail: string;
      orgId: string;
      targetId: string;
      metadata: Record<string, unknown>;
    }[];
    expect(events.map((e) => e.metadata)).toEqual([
      { applicationId: f.appId, app: "uoe", member: "gina@acme.test", added: [], removed: ["uoe:files:download"], now: [] },
      {
        applicationId: f.appId,
        app: "uoe",
        member: "gina@acme.test",
        added: ["uoe:files:download"],
        removed: [],
        now: ["uoe:files:download"],
      },
    ]);
    expect(events[0]).toMatchObject({ actorEmail: "alice@acme.test", orgId: f.acme, targetId: f.gina });

    // role changes are readable too: names added and removed
    ok(await alice.req("PUT", `/admin/orgs/${f.acme}/members/${f.gina}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }));
    const roleEvent = (await owner.req("GET", "/admin/audit?action=app_access.set")).json().items[0];
    expect(roleEvent.metadata).toMatchObject({ app: "uoe", member: "gina@acme.test", rolesAdded: ["viewer"], rolesRemoved: [] });
  });
  test("a resource may have sub-resources separated by dots; the key keeps 3 parts", async () => {
    const mk = (resource: string) => owner.req("POST", `/admin/apps/${f.appId}/permissions`, { json: { resource, action: "configure" } });
    const r = await mk("panel.alerts");
    ok(r, 201);
    expect(r.json().key).toBe("uoe:panel.alerts:configure");
    ok(await mk("panel.rotator.schedule"), 201);
    for (const bad of ["panel..alerts", ".panel", "panel.", "panel:alerts", "Panel.alerts"]) ok(await mk(bad), 400);
  });
  test("a permission of another app cannot join a role", async () => {
    const p = await owner.req("POST", `/admin/apps/${f.confId}/permissions`, { json: { resource: "deals", action: "read" } });
    ok(await owner.req("PUT", `/admin/roles/${f.viewer}/permissions/${p.json().id}`), 422);
  });
  test("role x permission matrix: one atomic save, one audit event with the diff", async () => {
    const app = f.confId!;
    const role = async (name: string) => (await owner.req("POST", `/admin/apps/${app}/roles`, { json: { name } })).json().id as string;
    const perm = async (action: string) =>
      (await owner.req("POST", `/admin/apps/${app}/permissions`, { json: { resource: "files", action } })).json().id as string;
    const [r1, r2] = [await role("mx_one"), await role("mx_two")];
    const [a, b, cc] = [await perm("upload"), await perm("download"), await perm("delete")];
    const put = (cl: Client, roles: { roleId: string; permissionIds: string[] }[]) =>
      cl.req("PUT", `/admin/apps/${app}/role-permissions`, { json: { roles } });
    const permsOf = async (id: string) =>
      ((await owner.req("GET", `/admin/apps/${app}/roles`)).json() as { id: string; permissionIds: string[] }[])
        .find((r) => r.id === id)!
        .permissionIds.sort();

    const first = await put(owner, [
      { roleId: r1, permissionIds: [a, b] },
      { roleId: r2, permissionIds: [cc] },
    ]);
    ok(first);
    expect(first.json().changes).toHaveLength(2);
    expect(await permsOf(r1)).toEqual([a, b].sort());

    // only the listed roles change; the answer says what was added and removed
    const second = await put(owner, [{ roleId: r1, permissionIds: [b] }]);
    ok(second);
    expect(second.json().changes).toEqual([{ roleId: r1, added: [], removed: [a] }]);
    expect(await permsOf(r2)).toEqual([cc]);

    // nothing to change: no event
    expect((await put(owner, [{ roleId: r1, permissionIds: [b] }])).json().changes).toEqual([]);

    // a permission of another app: 422 and nothing is written (all or nothing)
    const other = await owner.req("POST", `/admin/apps/${f.appId}/permissions`, { json: { resource: "mx", action: "read" } });
    ok(
      await put(owner, [
        { roleId: r2, permissionIds: [] },
        { roleId: r1, permissionIds: [b, other.json().id] },
      ]),
      422,
    );
    expect(await permsOf(r2)).toEqual([cc]);

    ok(await put(alice, [{ roleId: r1, permissionIds: [] }]), 403);

    const events = (await owner.req("GET", "/admin/audit?action=role.permissions.set")).json().items as {
      targetId: string;
      metadata: { changes: { role: string; added: string[]; removed: string[] }[] };
    }[];
    expect(events).toHaveLength(2);
    expect(events[0]!.targetId).toBe(app);
    expect(events[0]!.metadata.changes).toEqual([{ role: "mx_one", added: [], removed: [expect.stringMatching(/:files:upload$/)] }]);
  });

  test("invitations: ADMIN may invite MEMBER with delegable roles only; accept is single-use", async () => {
    ok(await bob.req("POST", `/admin/orgs/${f.acme}/invitations`, { json: { email: "x@acme.test", orgRole: "ADMIN" } }), 403);
    ok(await bob.req("POST", `/admin/orgs/${f.acme}/invitations`, { json: { email: "x@acme.test", roleIds: [f.admin] } }), 403);
    const inv = await bob.req("POST", `/admin/orgs/${f.acme}/invitations`, { json: { email: "Erin@Acme.test", roleIds: [f.viewer] } });
    ok(inv, 201);
    const token = inv.json().token;
    ok(await newClient().req("POST", "/invitations/accept", { json: { token } }), 400); // new account needs name + password
    const acc = await newClient().req("POST", "/invitations/accept", { json: { token, name: "Erin", password: "erin-password-123" } });
    ok(acc);
    f.erinUser = acc.json().userId;
    ok(await newClient().req("POST", "/invitations/accept", { json: { token, name: "Erin", password: "erin-password-123" } }), 410);
    const erin = await newClient().login("erin@acme.test", "erin-password-123");
    const t = await getTokens(erin);
    expect((await claims(t.access_token)).permissions).toEqual(["uoe:users:read"]);
  });
});

describe("OIDC", () => {
  test("discovery and JWKS", async () => {
    const d = (await newClient().req("GET", "/.well-known/openid-configuration")).json();
    expect(d.code_challenge_methods_supported).toEqual(["S256"]);
    expect(d.id_token_signing_alg_values_supported).toContain("RS256");
    const jwks = (await newClient().req("GET", "/jwks.json")).json();
    expect(jwks.keys[0]).toMatchObject({ kty: "RSA", alg: "RS256", use: "sig" });
    expect(jwks.keys[0].d).toBeUndefined();
  });

  test("code + PKCE yields org-scoped tokens with the audience app's permissions only", async () => {
    const { challenge, verifier } = pkce();
    const { url } = await authorize(carol, { challenge, nonce: "abc" });
    expect(url!.origin + url!.pathname).toBe(CB);
    expect(url!.searchParams.get("state")).toBe("st8");
    expect(url!.searchParams.get("iss")).toBe("https://auth.test");
    const r = await tokenReq(url!.searchParams.get("code")!, verifier);
    ok(r);
    expect(r.headers["cache-control"]).toBe("no-store");
    const t = r.json();
    const at = await claims(t.access_token);
    expect(decodeProtectedHeader(t.access_token)).toMatchObject({ alg: "RS256", typ: "at+jwt" });
    expect(decodeProtectedHeader(t.access_token).kid).toBeTruthy();
    expect(at).toMatchObject({
      iss: "https://auth.test",
      sub: f.carolUser,
      aud: f.clientId,
      org_id: f.acme,
      org_slug: "acme",
      org_role: "MEMBER",
      roles: ["viewer"],
      permissions: ["uoe:users:read"],
      amr: ["pwd"],
    });
    expect(at.sid).toBeTruthy();
    expect(at.acr).toBeTruthy();
    expect(at.exp - at.iat).toBe(c.env.ACCESS_TOKEN_TTL);
    const id = await claims(t.id_token);
    expect(id).toMatchObject({
      nonce: "abc",
      aud: f.clientId,
      sub: f.carolUser,
      name: "carol",
      email: "carol@acme.test",
      email_verified: false,
    });
    expect(id.permissions).toBeUndefined();
    const ui = await newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } });
    ok(ui);
    expect(ui.json()).toMatchObject({ sub: f.carolUser, org_slug: "acme", email_verified: false });
    await c.services.users.markEmailVerified(f.carolUser!);
    const again = await newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } });
    expect(again.json().email_verified).toBe(true);
    await c.services.db.user.update({ where: { id: f.carolUser }, data: { emailVerifiedAt: null } });
    ok(await newClient().req("GET", "/userinfo"), 401);
    // a person's token is not an application's
    ok(await newClient().req("GET", "/v1/orgs", { headers: { authorization: `Bearer ${t.access_token}` } }), 401);
  });

  test("authorize never redirects for a bad client or redirect_uri", async () => {
    const { challenge } = pkce();
    for (const o of [
      { redirect: "http://localhost:4000/cb/" },
      { redirect: "http://localhost:4000/cb?x=1" },
      { redirect: "http://evil.test/cb" },
      { clientId: "nope" },
    ]) {
      const { r } = await authorize(carol, { challenge, ...o });
      expect(r.statusCode).toBe(400);
      expect(r.headers.location).toBeUndefined();
    }
  });
  test("POST /authorize works like GET (OIDC Core 3.1.2.1)", async () => {
    const { challenge } = pkce();
    const form = {
      client_id: f.clientId!,
      redirect_uri: CB,
      response_type: "code",
      scope: "openid",
      state: "p",
      code_challenge: challenge,
      code_challenge_method: "S256",
    };
    const r = await carol.req("POST", "/authorize", { form });
    ok(r, 303);
    expect(new URL(String(r.headers.location)).searchParams.get("code")).toBeTruthy();
    const anon = await newClient().req("POST", "/authorize", { form });
    expect(String(anon.headers.location)).toStartWith("/login?return_to=%2Fauthorize%3F"); // replayable as GET
  });
  test("PKCE is mandatory and S256 only; errors go back to the client", async () => {
    const { challenge } = pkce();
    expect((await authorize(carol, { challenge, method: "plain" })).url!.searchParams.get("error")).toBe("invalid_request");
    const q = new URLSearchParams({ client_id: f.clientId!, redirect_uri: CB, response_type: "code", scope: "openid", state: "s" });
    expect(new URL(String((await carol.req("GET", `/authorize?${q}`)).headers.location)).searchParams.get("error")).toBe("invalid_request");
    expect((await authorize(carol, { challenge, scope: "profile" })).url!.searchParams.get("error")).toBe("invalid_scope");
  });
  test("no session -> login redirect that returns to /authorize; prompt=none -> login_required", async () => {
    const { challenge } = pkce();
    const anon = newClient();
    const { url } = await authorize(anon, { challenge });
    expect(url!.pathname).toBe("/login");
    expect(url!.searchParams.get("return_to")).toStartWith("/authorize?");
    expect((await authorize(anon, { challenge, prompt: "none" })).url!.searchParams.get("error")).toBe("login_required");
  });
  test("platform staff get NO automatic access inside client apps", async () => {
    const { challenge } = pkce();
    expect((await authorize(owner, { challenge })).url!.searchParams.get("error")).toBe("access_denied");
    expect((await authorize(bob, { challenge })).url!.searchParams.get("error")).toBe("access_denied"); // admin of acme, but no AppAccess
  });
  test("login form: CSRF protected, open redirects blocked, session cookie is __Host-", async () => {
    const cl = newClient();
    const page = await cl.req("GET", "/login?return_to=/authorize");
    ok(page);
    const csrf = /name="_csrf" value="([^"]+)"/.exec(page.body)![1]!;
    expect(cl.jar.has("__Host-aegis_csrf")).toBe(true);
    cl.csrf = "";
    const post = (extra: Record<string, string>) =>
      cl.req("POST", "/login", { form: { email: "carol@acme.test", password: PW, ...extra } });
    ok(await post({ return_to: "/x" }), 403); // no token
    ok(await post({ _csrf: csrf, return_to: "//evil.test" }), 400);
    const good = await post({ _csrf: csrf, return_to: "/authorize?x=1" });
    ok(good, 303);
    expect(good.headers.location).toBe("/authorize?x=1");
    expect(cl.jar.has("__Host-aegis_sid")).toBe(true);
    const sc = String(good.headers["set-cookie"]);
    expect(sc).toMatch(/Secure/);
    expect(sc).toMatch(/HttpOnly/);
    expect(sc).not.toMatch(/Domain=/);
    const bad = await post({ _csrf: csrf, password: "wrong" });
    ok(bad, 401);
    expect(bad.body).toContain("Usuário ou senha incorretos");
  });

  test("auth code is single use; replay revokes the tokens it produced", async () => {
    const { challenge, verifier } = pkce();
    const code = (await authorize(carol, { challenge })).url!.searchParams.get("code")!;
    const first = await tokenReq(code, verifier);
    ok(first);
    const replay = await tokenReq(code, verifier);
    ok(replay, 400);
    expect(replay.json().error).toBe("invalid_grant");
    expect((await refreshReq(first.json().refresh_token)).json().error).toBe("invalid_grant");
  });
  test("PKCE verifier, redirect_uri and client are bound to the code", async () => {
    const a = pkce(),
      b = pkce();
    const code = () => authorize(carol, { challenge: a.challenge }).then((x) => x.url!.searchParams.get("code")!);
    expect((await tokenReq(await code(), b.verifier)).json().error).toBe("invalid_grant");
    expect((await tokenReq(await code(), a.verifier, { redirect_uri: "http://localhost:4000/other" })).json().error).toBe("invalid_grant");
    ok(await tokenReq(await code(), "short"), 400);
    ok(await tokenReq(await code(), a.verifier, { client_id: "nope" }), 401);
  });
  test("code expires after 60s", async () => {
    const { challenge, verifier } = pkce();
    const code = (await authorize(carol, { challenge })).url!.searchParams.get("code")!;
    await c.services.db.authCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await tokenReq(code, verifier)).json().error).toBe("invalid_grant");
  });
  test("codes are hashed at rest", async () => {
    const { challenge } = pkce();
    const code = (await authorize(carol, { challenge })).url!.searchParams.get("code")!;
    expect(await c.services.db.authCode.count({ where: { codeHash: code } })).toBe(0);
  });
  test("confidential clients must authenticate", async () => {
    const { challenge, verifier } = pkce();
    const code = (await authorize(carol, { challenge, clientId: f.confClient })).url; // carol has no access to crm
    expect(code!.searchParams.get("error")).toBe("access_denied");
    const r = await newClient().req("POST", "/token", {
      form: { grant_type: "authorization_code", code: "x", redirect_uri: CB, code_verifier: verifier, client_id: f.confClient! },
    });
    ok(r, 401);
    expect(r.json().error).toBe("invalid_client");
    const basic = `Basic ${Buffer.from(`${f.confClient}:${f.confSecret}`).toString("base64")}`;
    const r2 = await newClient().req("POST", "/token", {
      form: { grant_type: "authorization_code", code: "x", redirect_uri: CB, code_verifier: verifier },
      headers: { authorization: basic },
    });
    expect(r2.json().error).toBe("invalid_grant"); // authenticated, then the bogus code is refused
    expect(
      (await newClient().req("POST", "/token", { form: { grant_type: "password" }, headers: { authorization: basic } })).json().error,
    ).toBe("unsupported_grant_type");
  });

  test("refresh rotates; reusing a rotated token revokes the whole family", async () => {
    const t = await getTokens(carol);
    const r1 = await refreshReq(t.refresh_token);
    ok(r1);
    expect(r1.json().refresh_token).not.toBe(t.refresh_token);
    expect((await claims(r1.json().access_token)).permissions).toEqual(["uoe:users:read"]);
    const reuse = await refreshReq(t.refresh_token);
    ok(reuse, 400);
    expect(reuse.json().error).toBe("invalid_grant");
    expect((await refreshReq(r1.json().refresh_token)).json().error).toBe("invalid_grant"); // family dead
    const metrics = (await newClient().req("GET", "/metrics", { headers: { authorization: "Bearer test-metrics-token-1234" } })).body;
    expect(metrics).toMatch(/aegis_refresh_token_reuse_total \d+/);
    expect(metrics).not.toMatch(/aegis_refresh_token_reuse_total 0\n/);
  });
  test("the picture goes in the id_token and in userinfo, only when there is one", async () => {
    const bodyOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());
    const info = async (at: string) => (await newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${at}` } })).json();
    const before = await getTokens(carol);
    expect(bodyOf(before.id_token).picture).toBeUndefined();
    expect((await info(before.access_token)).picture).toBeUndefined();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
    ok(await carol.req("PUT", "/me/avatar", { json: { image: png.toString("base64") } }));
    const t = (await refreshReq(before.refresh_token)).json(); // a refresh brings it too
    const { picture } = bodyOf(t.id_token);
    expect(picture).toMatch(/^https:\/\/auth\.test\/pictures\/[0-9a-f-]{36}$/);
    expect((await info(t.access_token)).picture).toBe(picture);
    ok(await newClient().req("GET", new URL(picture).pathname));
    expect(bodyOf(t.access_token).picture).toBeUndefined();
    ok(await carol.req("DELETE", "/me/avatar"));
  });
  test("90 days after the sign-in no refresh works, however often it was used", async () => {
    const DAY = 24 * 3600_000;
    const { db } = c.services;
    const rowOf = (rt: string) =>
      db.refreshToken.findUniqueOrThrow({ where: { tokenHash: createHash("sha256").update(rt).digest("hex") }, include: { family: true } });
    const t = await getTokens(carol);
    const { familyId, expiresAt } = await rowOf(t.refresh_token);
    expect(Math.round((expiresAt.getTime() - Date.now()) / DAY)).toBe(30); // unused: 30 days
    const signedIn = (daysAgo: number) =>
      db.refreshFamily.update({ where: { id: familyId }, data: { authTime: new Date(Date.now() - daysAgo * DAY) } });

    await signedIn(80);
    const r = await refreshReq(t.refresh_token);
    ok(r);
    const next = await rowOf(r.json().refresh_token);
    expect(next.expiresAt.getTime()).toBe(next.family.authTime.getTime() + 90 * DAY); // 10 days left, not 30 more

    await signedIn(90); // a token made before the limit existed may still say it is valid
    const late = await refreshReq(r.json().refresh_token);
    ok(late, 400);
    expect(late.json().error).toBe("invalid_grant");
  });
  test("concurrent use of one refresh token lets exactly one win", async () => {
    const t = await getTokens(carol);
    const rs = await Promise.all([refreshReq(t.refresh_token), refreshReq(t.refresh_token)]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  });
  test("role changes take effect on refresh", async () => {
    const t = await getTokens(carol);
    ok(await owner.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer, f.admin] } }));
    const r = await refreshReq(t.refresh_token);
    ok(r);
    expect((await claims(r.json().access_token)).permissions).toEqual(["uoe:users:read", "uoe:users:write"]);
    ok(await owner.req("PUT", `/admin/orgs/${f.acme}/members/${f.carol}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }));
  });

  test("signing key rotation keeps old tokens verifiable and signs with the new kid", async () => {
    const before = await getTokens(carol);
    const oldKid = decodeProtectedHeader(before.access_token).kid;
    ok(await owner.req("POST", "/admin/signing-keys/rotate"));
    const jwks = (await newClient().req("GET", "/jwks.json")).json();
    expect(jwks.keys.length).toBe(2);
    expect((await claims(before.access_token)).sub).toBe(f.carolUser);
    const after = await getTokens(carol);
    expect(decodeProtectedHeader(after.access_token).kid).not.toBe(oldKid);
    // once the grace window passes, the retired key leaves the JWKS
    await c.services.db.signingKey.updateMany({ where: { kid: oldKid! }, data: { notAfter: new Date(Date.now() - 1000) } });
    expect((await newClient().req("GET", "/jwks.json")).json().keys.length).toBe(1);
  });

  test("an unknown application ends on a page with nowhere to go", async () => {
    const r = await newClient().req("GET", "/authorize?client_id=nope&redirect_uri=http://evil.test/cb&response_type=code");
    ok(r, 400);
    expect(r.body).toContain("Requisição inválida");
    expect(r.body).toContain("Não foi possível identificar o aplicativo.");
    expect(r.body).not.toContain("Entrar novamente");
    expect(r.body).not.toContain("evil.test");
  });

  test("multiple orgs: org picker, then org binds to the token and family", async () => {
    ok(await owner.req("PUT", `/admin/orgs/${f.globex}/apps/${f.appId}`));
    const u = await c.services.users.create({ email: "eve@multi.test", name: "Eve" });
    await c.services.credentials.setPassword(u.id, PW);
    const ma = await c.services.orgs.addMember(f.acme!, u.id, "MEMBER"),
      mg = await c.services.orgs.addMember(f.globex!, u.id, "MEMBER");
    ok(await owner.req("PUT", `/admin/orgs/${f.acme}/members/${ma.id}/apps/${f.appId}`, { json: { roleIds: [f.viewer] } }));
    ok(await owner.req("PUT", `/admin/orgs/${f.globex}/members/${mg.id}/apps/${f.appId}`, { json: { roleIds: [f.admin] } }));
    const eve = await newClient().login("eve@multi.test", PW);
    const { challenge } = pkce();
    const picker = await authorize(eve, { challenge });
    ok(picker.r);
    const page = picker.r.body;
    expect(page).toContain("Selecione uma organização");
    expect(page).toContain("org=globex");
    expect(page.match(/class="card-row"/g)).toHaveLength(2);
    expect(page).toContain("<small>Membro</small>");
    expect(page).toContain("Conectado como eve@multi.test");
    // another account comes back to the same request
    const back = /href="\/login\?return_to=([^"]+)">Trocar de conta/.exec(page)![1]!;
    expect(decodeURIComponent(back)).toStartWith("/authorize?");
    expect(decodeURIComponent(back)).toContain(`code_challenge=${challenge}`);
    // no icon: the initial. An icon goes inside the page, its address stays private. A name is text
    expect(page).not.toContain('src="data:image');
    const was = await c.services.orgs.mustGet(f.globex!);
    ok(await owner.req("PATCH", `/admin/orgs/${f.globex}`, { json: { name: "<b>Globex" } }));
    ok(await owner.req("PUT", `/admin/orgs/${f.globex}/icon`, { json: { image: PNG } }));
    const with1 = (await authorize(eve, { challenge })).r.body;
    expect(with1.match(/src="data:image\/png;base64,/g)).toHaveLength(1);
    expect(with1).toContain("&lt;b&gt;Globex");
    expect(with1).not.toContain("<b>Globex");
    ok(await owner.req("PATCH", `/admin/orgs/${f.globex}`, { json: { name: was.name } }));
    expect((await authorize(eve, { challenge, prompt: "none" })).url!.searchParams.get("error")).toBe("interaction_required");
    expect((await authorize(eve, { challenge, org: "nope" })).url!.searchParams.get("error")).toBe("access_denied");
    const t = await getTokens(eve, "globex");
    const at = await claims(t.access_token);
    expect(at).toMatchObject({ org_slug: "globex", roles: ["admin"] });
    expect((await claims((await refreshReq(t.refresh_token)).json().access_token)).org_slug).toBe("globex");
  });

  test("RP-initiated logout: exact post_logout_redirect_uri only, session revoked", async () => {
    const cl = await newClient().login("carol@acme.test", PW);
    const t = await getTokens(cl);
    const bad = await cl.req(
      "GET",
      `/logout?id_token_hint=${t.id_token}&post_logout_redirect_uri=${encodeURIComponent("http://evil.test/")}`,
    );
    ok(bad);
    expect(bad.headers.location).toBeUndefined();
    const cl2 = await newClient().login("carol@acme.test", PW);
    const t2 = await getTokens(cl2);
    const good = await cl2.req("GET", `/logout?id_token_hint=${t2.id_token}&post_logout_redirect_uri=${encodeURIComponent(BYE)}&state=xyz`);
    ok(good, 303);
    expect(good.headers.location).toBe(`${BYE}?state=xyz`);
    expect((await refreshReq(t2.refresh_token)).json().error).toBe("invalid_grant");
    ok(await cl2.req("GET", "/admin/orgs"), 401);
  });
});

describe("suspension revokes sessions and refresh families", () => {
  test("suspending a user", async () => {
    const cl = await newClient().login("carol@acme.test", PW);
    const t = await getTokens(cl);
    ok(await alice.req("POST", `/admin/users/${f.carolUser}/suspend`), 403); // not staff
    ok(await owner.req("POST", `/admin/users/${f.carolUser}/suspend`));
    expect((await refreshReq(t.refresh_token)).json().error).toBe("invalid_grant");
    ok(await cl.req("GET", "/admin/orgs"), 401); // session revoked
    expect((await newClient().req("POST", "/admin/session", { json: { email: "carol@acme.test", password: PW } })).statusCode).toBe(401);
    const ui = await newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } });
    ok(ui, 401);
    ok(await owner.req("POST", `/admin/users/${f.carolUser}/unsuspend`));
    await newClient().login("carol@acme.test", PW);
  });
  test("suspending a member only affects that org", async () => {
    const t = await getTokens(await newClient().login("carol@acme.test", PW));
    ok(await alice.req("POST", `/admin/orgs/${f.acme}/members/${f.carol}/suspend`));
    expect((await refreshReq(t.refresh_token)).json().error).toBe("invalid_grant");
    ok(await alice.req("POST", `/admin/orgs/${f.acme}/members/${f.carol}/unsuspend`));
  });
  test("suspending an org (staff only)", async () => {
    const t = await getTokens(await newClient().login("carol@acme.test", PW));
    ok(await alice.req("POST", `/admin/orgs/${f.acme}/suspend`), 403);
    ok(await owner.req("POST", `/admin/orgs/${f.acme}/suspend`));
    expect((await refreshReq(t.refresh_token)).json().error).toBe("invalid_grant");
    const { challenge } = pkce();
    const cl = await newClient().login("carol@acme.test", PW);
    expect((await authorize(cl, { challenge })).url!.searchParams.get("error")).toBe("access_denied");
    ok(await alice.req("GET", `/admin/orgs/${f.acme}/members`), 404); // suspended org: owner loses rights too
    ok(await owner.req("POST", `/admin/orgs/${f.acme}/unsuspend`));
  });
  test("someone in an Aegis group cannot suspend an admin, but can suspend ordinary users", async () => {
    const u = await c.services.users.create({ email: "padmin@example.test", name: "PA" });
    await c.services.credentials.setPassword(u.id, PW);
    await giveAegis(c, u.id);
    const padmin = await newClient().login("padmin@example.test", PW);
    const ownerId = (await owner.req("GET", "/admin/session")).json().userId;
    ok(await padmin.req("POST", `/admin/users/${ownerId}/suspend`), 403);
    ok(await padmin.req("POST", `/admin/users/${f.daveUser}/suspend`));
    ok(await padmin.req("POST", `/admin/users/${f.daveUser}/unsuspend`));
    ok(await owner.req("POST", `/admin/users/${u.id}/suspend`)); // an admin may suspend someone with access to Aegis
  });
  test("a globally suspended owner does not count for last-owner protection", async () => {
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "twoown", name: "Two" } })).json();
    const o1 = await c.services.users.create({ email: "o1@two.test", name: "o1" }),
      o2 = await c.services.users.create({ email: "o2@two.test", name: "o2" });
    for (const u of [o1, o2]) await c.services.credentials.setPassword(u.id, PW);
    const m1 = await c.services.orgs.addMember(org.id, o1.id, "OWNER");
    await c.services.orgs.addMember(org.id, o2.id, "OWNER");
    ok(await owner.req("POST", `/admin/users/${o2.id}/suspend`));
    const cl = await newClient().login("o1@two.test", PW);
    ok(await cl.req("PATCH", `/admin/orgs/${org.id}/members/${m1.id}`, { json: { orgRole: "MEMBER" } }), 403);
  });
  test("nobody suspends themselves", async () => {
    const me = (await owner.req("GET", "/admin/session")).json();
    ok(await owner.req("POST", `/admin/users/${me.userId}/suspend`), 409);
  });

  test("user page: overview with every org, factors and app access; staff only", async () => {
    const r = await owner.req("GET", `/admin/users/${f.aliceUser}/overview`);
    ok(r);
    const o = r.json();
    expect(o.user).toMatchObject({ id: f.aliceUser, email: "alice@acme.test" });
    expect(o.factors).toEqual({ passkeys: expect.any(Number), totp: expect.any(Boolean), recoveryCodes: expect.any(Number), google: null });
    const acme = o.memberships.find((m: { orgId: string }) => m.orgId === f.acme);
    expect(acme).toMatchObject({ memberId: f.alice, orgSlug: "acme", orgRole: "OWNER", status: "ACTIVE" });
    expect(Array.isArray(acme.apps)).toBe(true);
    ok(await alice.req("GET", `/admin/users/${f.aliceUser}/overview`), 403); // org owners keep the org page
  });

  test("staff add an existing user to another org directly (audited)", async () => {
    const add = (cl: Client, orgId: string, userId: string, orgRole = "MEMBER") =>
      cl.req("POST", `/admin/orgs/${orgId}/members`, { json: { userId, orgRole } });
    ok(await add(alice, f.globex!, f.carolUser!), 403); // an org owner invites instead
    const r = await add(owner, f.globex!, f.carolUser!);
    ok(r, 201);
    expect(r.json()).toMatchObject({ orgId: f.globex, userId: f.carolUser, orgRole: "MEMBER" });
    ok(await add(owner, f.globex!, f.carolUser!), 409); // already a member
    const orgs = (await owner.req("GET", `/admin/users/${f.carolUser}/overview`))
      .json()
      .memberships.map((m: { orgSlug: string }) => m.orgSlug);
    expect(orgs.sort()).toEqual(["acme", "globex"]);
    const ev = (await owner.req("GET", "/admin/audit?action=org.member.add")).json().items[0];
    expect(ev).toMatchObject({ orgId: f.globex, metadata: { member: "carol@acme.test", orgRole: "MEMBER" } });

    // activity: events where the user acted or was the target (also as a member of an org)
    const act = (await owner.req("GET", `/admin/users/${f.carolUser}/activity`)).json().items as { action: string }[];
    expect(act.map((e) => e.action)).toContain("org.member.add");
    ok(await alice.req("GET", `/admin/users/${f.carolUser}/activity`), 403);
  });
});

describe("suspended org: no new tokens", () => {
  test("a user of a suspended org cannot obtain tokens: authorize blocked, code exchange and refresh rejected", async () => {
    const cl = await newClient().login("carol@acme.test", PW);
    const t = await getTokens(cl);
    const pending = pkce();
    const code = (await authorize(cl, { challenge: pending.challenge })).url!.searchParams.get("code")!; // issued BEFORE suspension
    ok(await owner.req("POST", `/admin/orgs/${f.acme}/suspend`));
    try {
      expect((await authorize(cl, { challenge: pkce().challenge })).url!.searchParams.get("error")).toBe("access_denied");
      expect((await tokenReq(code, pending.verifier)).json().error).toBe("invalid_grant");
      expect((await refreshReq(t.refresh_token)).json().error).toBe("invalid_grant");
      const ui = await newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } });
      ok(ui, 401);
    } finally {
      ok(await owner.req("POST", `/admin/orgs/${f.acme}/unsuspend`));
    }
  });
});

describe("token forgery and misuse", () => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  test("userinfo rejects tampered, unsigned, foreign-key and wrong-type tokens", async () => {
    const t = await getTokens(await newClient().login("carol@acme.test", PW));
    const [h, p, sig] = t.access_token.split(".");
    const bearer = (tok: string) => newClient().req("GET", "/userinfo", { headers: { authorization: `Bearer ${tok}` } });
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    ok(await bearer(t.access_token));
    ok(await bearer(`${h}.${b64({ ...payload, org_slug: "globex", sub: f.daveUser })}.${sig}`), 401); // tampered claims
    ok(await bearer(`${b64({ alg: "none", typ: "at+jwt" })}.${p}.`), 401); // alg none
    ok(
      await bearer(`${b64({ alg: "HS256", typ: "at+jwt", kid: JSON.parse(Buffer.from(h, "base64url").toString()).kid })}.${p}.${sig}`),
      401,
    ); // alg confusion
    const { SignJWT, generateKeyPair } = await import("jose");
    const { privateKey } = await generateKeyPair("RS256");
    const sign = (claims: object, typ = "at+jwt", exp = "5m") =>
      new SignJWT(claims as any)
        .setProtectedHeader({ alg: "RS256", typ, kid: "evil" })
        .setIssuer("https://auth.test")
        .setExpirationTime(exp)
        .sign(privateKey);
    ok(await bearer(await sign({ sub: f.carolUser, org_id: f.acme })), 401); // signed by an unknown key
    ok(await bearer(t.id_token), 401); // id_token is not an access token (typ JWT)
  });
  test("an access token is issued for exactly one application audience", async () => {
    const t = await getTokens(await newClient().login("carol@acme.test", PW));
    const at = await claims(t.access_token);
    expect(at.aud).toBe(f.clientId);
    expect(at.aud).not.toBe(f.confClient);
  });
  test("user-controlled values are HTML-escaped on the picker and error pages", async () => {
    const { challenge } = pkce();
    const evil = await owner.req("POST", "/admin/orgs", { json: { slug: "xss", name: "<script>alert(1)</script>" } });
    ok(evil, 201);
    ok(await owner.req("PUT", `/admin/orgs/${evil.json().id}/apps/${f.appId}`));
    const u = await c.services.users.create({ email: "xss@multi.test", name: "X" });
    await c.services.credentials.setPassword(u.id, PW);
    const m1 = await c.services.orgs.addMember(evil.json().id, u.id, "MEMBER"),
      m2 = await c.services.orgs.addMember(f.acme!, u.id, "MEMBER");
    for (const [o, m] of [
      [evil.json().id, m1.id],
      [f.acme, m2.id],
    ])
      ok(await owner.req("PUT", `/admin/orgs/${o}/members/${m}/apps/${f.appId}`, { json: { roleIds: [] } }));
    const cl = await newClient().login("xss@multi.test", PW);
    const page = await authorize(cl, { challenge });
    expect(page.r.body).not.toContain("<script>alert(1)");
    expect(page.r.body).toContain("&lt;script&gt;");
  });
});

describe("observability", () => {
  test("/healthz is dependency-free; /readyz reports per-check status", async () => {
    ok(await newClient().req("GET", "/healthz"));
    const r = await newClient().req("GET", "/readyz");
    ok(r);
    expect(Object.keys(r.json().checks).sort()).toEqual(["database", "migrations", "signing_key"]);
    expect(r.json().checks.database.ms).toBeGreaterThanOrEqual(0);
  });
  test("/admin/health: the same checks for staff (with errors), refused to everyone else", async () => {
    const h = await owner.req("GET", "/admin/health");
    ok(h);
    expect(Object.keys(h.json().checks).sort()).toEqual(["database", "migrations", "signing_key"]);
    expect((await newClient().req("GET", "/admin/health")).statusCode).toBe(401);
  });
  test("/metrics is protected and uses route templates with bounded labels", async () => {
    ok(await newClient().req("GET", "/does-not-exist/123"), 404);
    ok(await newClient().req("GET", "/metrics"), 401);
    ok(await newClient().req("GET", "/metrics", { headers: { authorization: "Bearer wrong-token-wrong-token" } }), 401);
    const body = (await newClient().req("GET", "/metrics", { headers: { authorization: "Bearer test-metrics-token-1234" } })).body;
    expect(body).toContain('http_request_duration_seconds_bucket{le="0.005"');
    expect(body).toContain('route="/admin/orgs/:id/members/:memberId/apps/:appId"');
    expect(body).toContain('aegis_logins_total{method="password",result="bad_credentials"}');
    expect(body).toMatch(/aegis_tokens_issued_total\{grant_type="authorization_code"\}/);
    expect(body).toMatch(/aegis_authz_denied_total\{rule="[a-z_]+"\}/);
    expect(body).toMatch(/aegis_db_query_duration_seconds_bucket/);
    expect(body).toMatch(/aegis_db_pool_connections\{state="total"\}/);
    expect(body).toContain("process_cpu_user_seconds_total");
    expect(body).not.toContain(f.acme!);
    expect(body).not.toContain(f.carolUser!);
    expect(body).toContain('route="unmatched"');
    expect(body).toMatch(/status="401"/);
    expect(body).toMatch(/status="403"/); // login failures vs denials stay distinguishable
  });
  test("x-request-id is propagated when sane, regenerated otherwise", async () => {
    const good = await newClient().req("GET", "/healthz", { headers: { "x-request-id": "trace-abc-12345" } });
    expect(good.headers["x-request-id"]).toBe("trace-abc-12345");
    const bad = await newClient().req("GET", "/healthz", { headers: { "x-request-id": "x\ninjected log line" } });
    expect(bad.headers["x-request-id"]).not.toContain("injected");
  });
  test("audit log records business events separately from app logs", async () => {
    const a = await owner.req("GET", "/admin/audit?limit=200");
    ok(a);
    const actions = a.json().items.map((e: any) => e.action);
    for (const x of [
      "application.create",
      "auth.login",
      "auth.login_failed",
      "user.suspend",
      "org.suspend",
      "oidc.authorize",
      "invitation.accept",
      "signing_key.rotate",
    ])
      expect(actions).toContain(x);
    expect(JSON.stringify(a.json())).not.toMatch(/aegis_(cs|inv|rt)_/); // no secrets in audit metadata
    ok(await alice.req("GET", "/admin/audit"), 403);
  });
  test("audit list: filters by action prefix, actor email and dates, pages with a cursor, shows actor emails", async () => {
    const logins = (await owner.req("GET", "/admin/audit?action=auth.&actor=owner%40example.com&limit=200")).json();
    expect(logins.items.length).toBeGreaterThan(0);
    for (const e of logins.items) {
      expect(e.action.startsWith("auth.")).toBe(true);
      expect(e.actorEmail).toBe("owner@example.com");
    }
    expect((await owner.req("GET", "/admin/audit?actor=nobody%40x.test")).json()).toEqual({ items: [], nextCursor: null, total: 0 });

    // walk all events 3 by 3: no duplicates, no gaps, newest first
    const all = (await owner.req("GET", "/admin/audit?limit=200")).json().items.map((e: any) => e.id);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const r = await owner.req("GET", `/admin/audit?limit=3${cursor ? `&cursor=${cursor}` : ""}`);
      ok(r);
      seen.push(...r.json().items.map((e: any) => e.id));
      cursor = r.json().nextCursor;
    } while (cursor && seen.length < 400);
    expect(seen.slice(0, all.length)).toEqual(all);
    expect(new Set(seen).size).toBe(seen.length);

    const future = new Date(Date.now() + 3600_000).toISOString();
    expect((await owner.req("GET", `/admin/audit?from=${future}`)).json().items).toEqual([]);
    expect((await owner.req("GET", "/admin/audit?cursor=garbage")).statusCode).toBe(400);
  });
  test("docs are split into two specs", async () => {
    const spec = (c.app as any).swagger();
    expect(Object.keys(spec.paths)).toContain("/token");
    ok(await newClient().req("GET", "/docs/"), 200);
    ok(await newClient().req("GET", "/docs/admin/"), 200);
  });
  test("rate limit returns 429 and counts hits", async () => {
    const limited = await setup({ RATE_LIMIT_MAX: "3" });
    const cl = new Client(limited.app);
    const codes: number[] = [];
    for (let i = 0; i < 5; i++)
      codes.push((await cl.req("POST", "/admin/session", { json: { email: "nobody@x.test", password: "wrong-password" } })).statusCode);
    expect(codes).toEqual([401, 401, 401, 429, 429]);
    const m = (await cl.req("GET", "/metrics", { headers: { authorization: "Bearer test-metrics-token-1234" } })).body;
    expect(m).toMatch(/aegis_rate_limit_hits_total\{route="\/admin\/session"\} 2/);
    await limited.app.close();
  }, 30_000); // creates and migrates its own database
  test("helmet headers and uniform 404", async () => {
    const r = await newClient().req("GET", "/nope");
    ok(r, 404);
    expect(r.json().error.code).toBe("not_found");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
  });
});

describe("leakage: secrets never reach logs or metrics", () => {
  test("a full login/token/refresh/reset cycle leaves no secret in log lines or /metrics", async () => {
    const lines: string[] = [];
    const lc = await setup(
      { LOG_LEVEL: "info" },
      {
        write: (l) => {
          lines.push(l);
        },
      },
    );
    try {
      const o = await new Client(lc.app).login("owner@example.com", "owner-password-123");
      const app = (
        await o.req("POST", "/admin/apps", { json: { slug: "leak", name: "L", confidential: true, redirectUris: [CB] } })
      ).json();
      const org = (await o.req("POST", "/admin/orgs", { json: { slug: "leakorg", name: "L" } })).json();
      await o.req("PUT", `/admin/orgs/${org.id}/apps/${app.id}`);
      const u = await lc.services.users.create({ email: "leaky@leak.test", name: "Leaky" });
      await lc.services.credentials.setPassword(u.id, "leaky-secret-password-1");
      const m = await lc.services.orgs.addMember(org.id, u.id, "MEMBER");
      await o.req("PUT", `/admin/orgs/${org.id}/members/${m.id}/apps/${app.id}`, { json: { roleIds: [] } });
      const cl = await new Client(lc.app).login("leaky@leak.test", "leaky-secret-password-1");
      const { challenge, verifier } = pkce();
      const q = new URLSearchParams({
        client_id: app.clientId,
        redirect_uri: CB,
        response_type: "code",
        scope: "openid offline_access",
        state: "S",
        code_challenge: challenge,
        code_challenge_method: "S256",
      });
      const code = new URL(String((await cl.req("GET", `/authorize?${q}`)).headers.location)).searchParams.get("code")!;
      const basic = `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString("base64")}`;
      const tok = (
        await new Client(lc.app).req("POST", "/token", {
          form: { grant_type: "authorization_code", code, redirect_uri: CB, code_verifier: verifier },
          headers: { authorization: basic },
        })
      ).json();
      await new Client(lc.app).req("POST", "/token", {
        form: { grant_type: "refresh_token", refresh_token: tok.refresh_token },
        headers: { authorization: basic },
      });
      await new Client(lc.app).req("POST", "/admin/session", { json: { email: "leaky@leak.test", password: "wrong-password-xyz" } });
      const metrics = (await new Client(lc.app).req("GET", "/metrics", { headers: { authorization: "Bearer test-metrics-token-1234" } }))
        .body;
      const secrets = [
        tok.access_token,
        tok.id_token,
        tok.refresh_token,
        code,
        verifier,
        challenge,
        app.clientSecret,
        "leaky-secret-password-1",
        "wrong-password-xyz",
        [...cl.jar.values()][0]!,
        cl.csrf,
      ];
      const hay = lines.join("\n");
      expect(lines.length).toBeGreaterThan(5);
      for (const s of secrets) {
        expect(s?.length).toBeGreaterThan(5);
        expect(hay.includes(s!), `log leaked ${s!.slice(0, 8)}…`).toBe(false);
        expect(metrics.includes(s!)).toBe(false);
      }
      expect(hay).not.toContain("leaky@leak.test");
      expect(metrics).not.toContain("leaky@leak.test");
      for (const l of lines) {
        const j = JSON.parse(l);
        if (j.msg === "request") expect(j.route).not.toMatch(/\?|[0-9a-f]{8}-[0-9a-f]{4}/);
      } // templates only, no query/uuid
    } finally {
      await lc.app.close();
    }
  }, 30_000);
});
