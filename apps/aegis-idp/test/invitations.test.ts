import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { fakeMailer } from "../src/common/mailer";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client, orgId: string;
const mail = fakeMailer();
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const invite = async (email: string) => {
  const r = await owner.req("POST", `/admin/orgs/${orgId}/invitations`, { json: { email } });
  ok(r, 201);
  return r.json();
};

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  const o = await owner.req("POST", "/admin/orgs", { json: { slug: "invcorp", name: "Inv Corp" } });
  ok(o, 201);
  orgId = o.json().id;
});
afterAll(async () => {
  await c.app.close();
});

describe("invitations", () => {
  test("the link carries the token in the fragment and is emailed in plain text", async () => {
    const i = await invite("new@inv.test");
    expect(i.link).toBe(`https://auth.test/invite#${i.token}`);
    expect(i.emailed).toBe(true);
    const m = mail.sent.at(-1)!;
    expect(m.to).toBe("new@inv.test");
    expect(m.subject).toContain("Inv Corp");
    expect(m.text).toContain(i.link);
  });

  test("a failed send still creates the invitation (emailed: false, link to deliver by hand)", async () => {
    const down = await setup({}, undefined, { mailer: fakeMailer({ fail: true }).mailer });
    const o = await new Client(down.app).login("owner@falevox.com.br", "owner-password-123");
    const org = (await o.req("POST", "/admin/orgs", { json: { slug: "down", name: "Down" } })).json();
    const r = await o.req("POST", `/admin/orgs/${org.id}/invitations`, { json: { email: "x@down.test" } });
    ok(r, 201);
    expect(r.json().emailed).toBe(false);
    expect(r.json().link).toContain("/invite#aegis_inv_");
    await down.app.close();
  });

  test("preview tells the page what to show; a used token is gone", async () => {
    const i = await invite("fresh@inv.test");
    const anon = new Client(c.app);
    const p = await anon.req("POST", "/invitations/preview", { json: { token: i.token } });
    ok(p);
    expect(p.json()).toEqual({ orgName: "Inv Corp", email: "fresh@inv.test", orgRole: "MEMBER", hasAccount: false, signedInAs: null });
    ok(await anon.req("POST", "/invitations/accept", { json: { token: i.token, name: "Fresh", password: "fresh-password-123" } }));
    ok(await anon.req("POST", "/invitations/preview", { json: { token: i.token } }), 410);
    ok(await anon.req("POST", "/invitations/preview", { json: { token: "aegis_inv_does-not-exist-000" } }), 410);

    // an existing account: preview shows who this browser is signed in as
    const again = await invite("fresh@inv.test");
    ok(
      await owner.req(
        "DELETE",
        `/admin/orgs/${orgId}/members/${(await c.services.orgs.getMember(orgId, (await c.services.users.byEmail("fresh@inv.test"))!.id))!.id}`,
      ),
    );
    const fresh = await new Client(c.app).login("fresh@inv.test", "fresh-password-123");
    const p2 = (await fresh.req("POST", "/invitations/preview", { json: { token: again.token } })).json();
    expect(p2).toMatchObject({ hasAccount: true, signedInAs: "fresh@inv.test" });
    ok(await fresh.req("POST", "/invitations/accept", { json: { token: again.token } }));
  });

  test("a session still waiting for its second factor cannot accept", async () => {
    // owner is a platform member: a password-only session is restricted
    const i = await invite("owner@falevox.com.br");
    const half = new Client(c.app);
    const s = await half.req("POST", "/admin/session", { json: { email: "owner@falevox.com.br", password: "owner-password-123" } });
    ok(s);
    half.csrf = s.json().csrfToken;
    expect(s.json().mfa.satisfied).toBe(false);
    expect((await half.req("POST", "/invitations/preview", { json: { token: i.token } })).json().signedInAs).toBeNull();
    ok(await half.req("POST", "/invitations/accept", { json: { token: i.token } }), 401);
    ok(await owner.req("POST", "/invitations/accept", { json: { token: i.token } }));
  });

  test("the invite page is served without the token", async () => {
    const r = await c.app.inject({ method: "GET", url: "/invite" });
    ok(r);
    expect(r.body).toContain("/static/invite.js");
  });
});
