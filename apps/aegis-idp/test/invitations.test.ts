import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { fakeMailer } from "../src/common/mailer";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client, orgId: string;
const mail = fakeMailer();
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const invite = async (email: string, delivery: "email" | "link" = "link") => {
  const r = await owner.req("POST", `/admin/orgs/${orgId}/invitations`, { json: { email, delivery } });
  ok(r, 201);
  return r.json();
};

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
  const o = await owner.req("POST", "/admin/orgs", { json: { slug: "invcorp", name: "Inv Corp" } });
  ok(o, 201);
  orgId = o.json().id;
});
afterAll(async () => {
  await c.app.close();
});

describe("invitations", () => {
  test("the link carries the token in the fragment and is emailed in plain text", async () => {
    const copied = await invite("new@inv.test");
    expect(copied.link).toBe(`https://auth.test/invite#${copied.token}`);
    expect(copied.emailed).toBe(false);
    const i = await invite("new@inv.test", "email");
    expect(i).toMatchObject({ emailed: true, link: null, token: null }); // emailed: only the inbox has it
    const m = mail.sent.at(-1)!;
    expect(m.to).toBe("new@inv.test");
    expect(m.subject).toContain("Inv Corp");
    expect(m.text).toContain("https://auth.test/invite#aegis_inv_");
  });

  test("a failed send still creates the invitation (emailed: false, link to deliver by hand)", async () => {
    const down = await setup({}, undefined, { mailer: fakeMailer({ fail: true }).mailer });
    const o = await new Client(down.app).login("owner@example.com", "owner-password-123");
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
    expect(p.json()).toEqual({
      orgName: "Inv Corp",
      orgIcon: null,
      email: "fresh@inv.test",
      orgRole: "MEMBER",
      hasAccount: false,
      needsActivation: false,
      signedInAs: null,
      fromApp: false, // from the console: the page then opens the console
    });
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

  test("the preview carries the icon of the company, whose address stays private", async () => {
    const image = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]).toString("base64");
    ok(await owner.req("PUT", `/admin/orgs/${orgId}/icon`, { json: { image } }));
    const i = await invite("icon@inv.test");
    const anon = new Client(c.app);
    const p = await anon.req("POST", "/invitations/preview", { json: { token: i.token } });
    expect(p.json().orgIcon).toBe(`data:image/png;base64,${image}`);
    ok(await anon.req("GET", `/orgs/${orgId}/icon`), 401);
  });

  test("a session still waiting for its second factor cannot accept", async () => {
    await owner.enroll("owner@example.com"); // from now on a password-only session of theirs is restricted
    const i = await invite("owner@example.com");
    const half = new Client(c.app);
    const s = await half.req("POST", "/admin/session", { json: { email: "owner@example.com", password: "owner-password-123" } });
    ok(s);
    half.csrf = s.json().csrfToken;
    expect(s.json().mfa.satisfied).toBe(false);
    expect((await half.req("POST", "/invitations/preview", { json: { token: i.token } })).json().signedInAs).toBeNull();
    ok(await half.req("POST", "/invitations/accept", { json: { token: i.token } }), 401);
    ok(await owner.req("POST", "/invitations/accept", { json: { token: i.token } }));
  });

  const again = (id: string, delivery: "email" | "link") =>
    owner.req("POST", `/admin/orgs/${orgId}/invitations/${id}/link`, { json: { delivery } });
  const accept = (token: string) =>
    new Client(c.app).req("POST", "/invitations/accept", { json: { token, name: "N", password: "a-good-password-1" } });

  test("another link for the same invitation: both work until one is used; an expired invitation comes back to life", async () => {
    const i = await invite("twice@inv.test");
    const b = await again(i.id, "link");
    ok(b);
    await c.services.db.invitation.update({ where: { id: i.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    ok(await new Client(c.app).req("POST", "/invitations/preview", { json: { token: i.token } }), 410);
    const d = (await again(i.id, "link")).json();
    ok(await accept(d.token));
    ok(await accept(b.json().token), 410);
    ok(await again(i.id, "link"), 409); // accepted
  });
  test("a canceled invitation cannot be used, is not pending, and gets no new link", async () => {
    const i = await invite("cancel@inv.test");
    ok(await owner.req("DELETE", `/admin/orgs/${orgId}/invitations/${i.id}`), 204);
    ok(await accept(i.token), 410);
    ok(await again(i.id, "link"), 409);
    const count = async (state: string) =>
      (await owner.req("GET", `/admin/orgs/${orgId}/invitations?state=${state}&q=cancel@inv`)).json().total;
    expect([await count("pending"), await count("canceled")]).toEqual([0, 1]);
  });
  test("another org's invitation is not found", async () => {
    const i = await invite("tenant@inv.test");
    const other = (await owner.req("POST", "/admin/orgs", { json: { slug: "invother", name: "Other" } })).json().id;
    ok(await owner.req("POST", `/admin/orgs/${other}/invitations/${i.id}/link`, { json: { delivery: "link" } }), 404);
    ok(await owner.req("DELETE", `/admin/orgs/${other}/invitations/${i.id}`), 404);
  });
  test("an org ADMIN cannot take the link of an invitation stronger than them", async () => {
    const r = await owner.req("POST", `/admin/orgs/${orgId}/invitations`, {
      json: { email: "boss@inv.test", orgRole: "OWNER", delivery: "email" },
    });
    ok(r, 201);
    const a = await c.services.users.create({ email: "adm@inv.test", name: "Adm" });
    await c.services.credentials.setPassword(a.id, "a-good-password-1");
    await c.services.orgs.addMember(orgId, a.id, "ADMIN");
    const admin = await new Client(c.app).login("adm@inv.test", "a-good-password-1");
    const url = `/admin/orgs/${orgId}/invitations/${r.json().id}`;
    ok(await admin.req("POST", `${url}/link`, { json: { delivery: "link" } }), 403);
    ok(await admin.req("DELETE", url), 403);
  });
  test("accepting verifies the email only when the link was emailed", async () => {
    await invite("mailed@inv.test", "email");
    ok(await accept(mail.sent.at(-1)!.text.match(/#(\S+)/)![1]!));
    ok(await accept((await invite("handed@inv.test")).token));
    const at = async (e: string) => (await c.services.users.byEmail(e))!.emailVerifiedAt;
    expect(await at("mailed@inv.test")).not.toBeNull();
    expect(await at("handed@inv.test")).toBeNull();
  });
  test("an account waiting for activation cannot be taken through an invitation", async () => {
    ok(await owner.req("POST", "/admin/users", { json: { email: "waiting@inv.test", name: "W" } }), 201);
    const i = await invite("waiting@inv.test");
    const p = await new Client(c.app).req("POST", "/invitations/preview", { json: { token: i.token } });
    expect(p.json()).toMatchObject({ hasAccount: true, needsActivation: true });
    ok(await accept(i.token), 401);
  });

  test("the invite page is served without the token", async () => {
    const r = await c.app.inject({ method: "GET", url: "/invite" });
    ok(r);
    expect(r.body).toContain("/static/invite.js");
  });
});
