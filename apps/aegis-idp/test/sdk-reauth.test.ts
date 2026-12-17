import { afterAll, expect, test } from "bun:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createAegis } from "../../../packages/sdk/src/index";

// The SDK does not trust the browser: whoever edits prompt=login out of the URL comes back with an old auth_time.
const keys = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k", alg: "RS256" };
let claims: Record<string, unknown> | null = {};
const server = Bun.serve({
  port: 0,
  async fetch(req): Promise<Response> {
    if (new URL(req.url).pathname === "/jwks.json") return Response.json({ keys: [jwk] });
    if (!claims) return Response.json({ access_token: "a" });
    const jwt = new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "k" })
      .setIssuer(issuer)
      .setAudience("app")
      .setExpirationTime("5m");
    return Response.json({ access_token: "a", id_token: await jwt.sign(keys.privateKey) });
  },
});
const issuer = `http://localhost:${server.port}`;
afterAll(() => server.stop(true));
const aegis = createAegis({ issuer, clientId: "app", redirectUri: "http://x/cb" });

const back = (maxAge: number | undefined, age: number | null) => {
  const a = aegis.authorizeUrl({ maxAge });
  claims = { nonce: a.nonce, ...(age === null ? {} : { auth_time: Math.floor(Date.now() / 1000) - age }) };
  return aegis.handleCallback(new URLSearchParams({ code: "c", state: a.state, iss: issuer }), a);
};

test("what it asks for", () => {
  const q = (maxAge?: number) => new URL(aegis.authorizeUrl({ maxAge }).url).searchParams;
  expect([q(0).get("prompt"), q(0).get("max_age")]).toEqual(["login", null]);
  expect([q(300).get("prompt"), q(300).get("max_age")]).toEqual([null, "300"]);
  expect([q().get("prompt"), q().get("max_age")]).toEqual([null, null]);
});
test("an old, or missing, sign-in time is refused only when it was asked for", async () => {
  await back(undefined, 9999);
  await back(0, 0);
  await back(300, 200);
  for (const [max, age] of [
    [0, 60],
    [300, 400],
    [0, null],
  ] as const)
    await expect(back(max, age)).rejects.toThrow("did not sign in again");
});
test("Google alone proves nothing about now; with a second factor it does", async () => {
  const withAmr = (amr: string[]) => {
    const a = aegis.authorizeUrl({ maxAge: 0 });
    claims = { nonce: a.nonce, auth_time: Math.floor(Date.now() / 1000), amr };
    return aegis.handleCallback(new URLSearchParams({ code: "c", state: a.state, iss: issuer }), a);
  };
  await expect(withAmr(["fed"])).rejects.toThrow("did not sign in again");
  await withAmr(["fed", "otp"]);
  await withAmr(["pwd"]);
});
test("no id_token: refused", async () => {
  const a = aegis.authorizeUrl({ maxAge: 0 });
  claims = null;
  await expect(aegis.handleCallback(new URLSearchParams({ code: "c", state: a.state, iss: issuer }), a)).rejects.toThrow("no id_token");
});
