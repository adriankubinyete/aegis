// The holes found in the audit of 2026-12-16, each as the attack that worked.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INVITE_TTL_MS } from "../src/common/invite-ttl";
import { ipList } from "../src/common/ip-list";
import { unwritable } from "../src/common/logger";
import { fakeMailer, smtpMailer } from "../src/common/mailer";
import { trustHops } from "../src/common/origin";
import { Client, type Ctx, newAuthenticator, pkce, setup } from "./helpers";

const PW = "correct-horse-battery-1";
const mail = fakeMailer();
let c: Ctx, owner: Client, org: string, aegis: string;
const browser = () => new Client(c.app);
const person = async (email: string, orgId?: string, role: "OWNER" | "ADMIN" | "MEMBER" = "MEMBER") => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, PW);
  const m = orgId ? await c.services.orgs.addMember(orgId, u.id, role) : null;
  return { id: u.id, memberId: m?.id ?? "" };
};
const newOrg = async (slug: string) => (await owner.req("POST", "/admin/orgs", { json: { slug, name: slug } })).json().id as string;
const perm = async (key: string) => {
  const [resource = "", action = ""] = key.split(":");
  return (await c.services.db.permission.findFirstOrThrow({ where: { applicationId: aegis, resource, action } })).id;
};
const systemRole = async (systemKey: string) =>
  (await c.services.db.role.findFirstOrThrow({ where: { applicationId: aegis, systemKey } })).id;
const invite = (by: Client, orgId: string, email: string, orgRole = "MEMBER") =>
  by.req("POST", `/admin/orgs/${orgId}/invitations`, { json: { email, orgRole, delivery: "link" } });
const accept = (token: string) => browser().req("POST", "/invitations/accept", { json: { token, name: "New", password: PW } });

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await browser().login("owner@falevox.com.br", "owner-password-123");
  aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
  org = await newOrg("acme");
  await person("keep@h.test", org, "OWNER");
});
afterAll(() => c.app.close());

test("return_to never leaves this site, also with the characters a browser drops", async () => {
  for (const to of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "//evil.example", "/\\evil.example"]) {
    const b = browser();
    await b.pageCsrf();
    const form = { email: "keep@h.test", password: PW, return_to: to, _csrf: b.csrf };
    expect((await b.req("POST", "/login", { form })).statusCode, JSON.stringify(to)).toBe(400);
    expect((await b.req("GET", `/login?return_to=${encodeURIComponent(to)}`)).statusCode).toBe(400);
  }
});

test("an invitation works for one hour", async () => {
  const i = (await invite(await browser().login("keep@h.test", PW), org, "hour@h.test")).json();
  expect(INVITE_TTL_MS).toBe(3_600_000);
  expect(Math.abs(new Date(i.expiresAt).getTime() - Date.now() - INVITE_TTL_MS)).toBeLessThan(60_000);
  await c.services.db.invitation.update({ where: { id: i.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  expect((await accept(i.token)).statusCode).toBe(410);
});

test("someone removed cannot come back through an invitation they made", async () => {
  const boss = await person("boss@h.test", org, "OWNER");
  const b = await browser().login("boss@h.test", PW);
  const own = (await invite(b, org, "boss2@h.test", "OWNER")).json();
  const other = (await invite(b, org, "friend@h.test")).json();
  expect((await browser().req("POST", "/invitations/preview", { json: { token: own.token } })).statusCode).toBe(200);
  expect((await owner.req("DELETE", `/admin/orgs/${org}/members/${boss.memberId}`)).statusCode).toBe(200);
  expect((await browser().req("POST", "/invitations/preview", { json: { token: own.token } })).statusCode).toBe(410);
  expect((await accept(own.token)).statusCode).toBe(410);
  // sent again by someone who may: the new link works, the one the removed person holds does not
  const again = await owner.req("POST", `/admin/orgs/${org}/invitations/${other.id}/link`, { json: { delivery: "link" } });
  expect((await accept(other.token)).statusCode).toBe(410);
  expect((await accept(again.json().token)).statusCode).toBe(200);
});

test("the first password set through the inbox takes the account from whoever made it", async () => {
  const keep = await browser().login("keep@h.test", PW);
  await accept((await invite(keep, org, "victim@h.test")).json().token);
  const key = newAuthenticator();
  await (await browser().login("victim@h.test", PW)).stepUp(key);
  const ask = async () => {
    const v = browser();
    await v.pageCsrf();
    await v.req("POST", "/password/forgot", { json: { email: "victim@h.test" } });
    await Bun.sleep(200);
    const token = /#(aegis_pwd_\S+)/.exec(mail.sent.at(-1)!.text)![1]!;
    return v.req("POST", "/password/redeem", { json: { token, password: "a-password-of-their-own" } });
  };
  expect((await ask()).statusCode).toBe(200);
  expect(browser().passkeyLogin(key)).rejects.toThrow("passkey login failed");

  // the address is proved now: the next reset leaves the person's own factor alone
  const mine = newAuthenticator();
  await (
    await browser()
      .login("victim@h.test", "a-password-of-their-own")
      .catch(() => browser())
  )
    .stepUp(mine)
    .catch(() => undefined);
  const { id } = (await c.services.users.byEmail("victim@h.test"))!;
  const before = await c.services.passkeys.count(id);
  expect(before).toBeGreaterThan(0);
  await c.services.db.oneTimeToken.deleteMany({ where: { userId: id } }); // the 5 minutes between two mails
  expect((await ask()).statusCode).toBe(200);
  expect(await c.services.passkeys.count(id)).toBe(before);
});

test("a platform member's factors survive the first proof of their address", async () => {
  const { id } = (await c.services.users.byEmail("owner@falevox.com.br"))!;
  const l = await c.services.credentials.createLink(id);
  await c.services.credentials.markEmailed(l.id);
  const r = await browser().req("POST", "/password/redeem", { json: { token: l.token, password: "owner-password-123" } });
  expect(r.statusCode).toBe(200);
  expect(await c.services.passkeys.count(id)).toBe(1);
  owner = await browser().login("owner@falevox.com.br", "owner-password-123");
});

test("one permission at a time follows the same rule as the matrix", async () => {
  const platform = await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } });
  await person("admin@h.test", platform.id, "ADMIN");
  const url = `/admin/roles/${await systemRole("STAFF")}/permissions/${await perm("permissions:manage")}`;
  expect((await owner.req("DELETE", url)).statusCode).toBe(200);
  const admin = await browser().login("admin@h.test", PW);
  expect((await admin.req("PUT", url)).statusCode).toBe(403);
  expect((await admin.req("DELETE", url)).statusCode).toBe(403);
  expect((await owner.req("PUT", url)).statusCode).toBe(200);
});

test("without members:read nobody lists the members, but each one sees their own access", async () => {
  const m = await person("plain@h.test", org);
  const keep = (await c.services.orgs.getMember(org, (await c.services.users.byEmail("keep@h.test"))!.id))!;
  const b = await browser().login("plain@h.test", PW);
  const list = `/admin/orgs/${org}/members`;
  expect((await b.req("GET", list)).statusCode).toBe(200);
  const url = `/admin/roles/${await systemRole("MEMBER")}/permissions/${await perm("members:read")}`;
  await owner.req("DELETE", url);
  expect((await b.req("GET", list)).statusCode).toBe(403);
  expect((await b.req("GET", `${list}/${keep.id}/apps`)).statusCode).toBe(403);
  expect((await b.req("GET", `${list}/${m.memberId}/apps`)).statusCode).toBe(200);
  await owner.req("PUT", url);
});

test("an org that demands a second factor demands it in the console too", async () => {
  const strict = await newOrg("strict");
  await person("strict@h.test", strict, "OWNER");
  const b = await browser().login("strict@h.test", PW);
  expect((await b.req("PATCH", `/admin/orgs/${strict}`, { json: { requireMfa: true } })).statusCode).toBe(200);
  const off = () => b.req("PATCH", `/admin/orgs/${strict}`, { json: { requireMfa: false } });
  expect((await off()).json().error.code).toBe("mfa_required");
  await b.stepUp(newAuthenticator());
  const key = (await b.req("GET", "/me/passkeys")).json()[0].id;
  expect((await b.req("DELETE", `/me/passkeys/${key}`)).statusCode).toBe(409); // the last one stays
  expect((await off()).statusCode).toBe(200);
});

test("a code issued before signing out everywhere gives no tokens", async () => {
  const cb = "https://demo.test/cb";
  const app = (await owner.req("POST", "/admin/apps", { json: { slug: "demo", name: "Demo", redirectUris: [cb] } })).json();
  await owner.req("PUT", `/admin/orgs/${org}/apps/${app.id}`);
  const u = await person("code@h.test", org);
  await owner.req("PUT", `/admin/orgs/${org}/members/${u.memberId}/apps/${app.id}`, { json: { roleIds: [] } });
  const enter = async (between: () => Promise<unknown>) => {
    const b = await browser().login("code@h.test", PW);
    const p = pkce();
    const q = { client_id: app.clientId, redirect_uri: cb, response_type: "code", scope: "openid offline_access" };
    const r = await b.req("GET", `/authorize?${new URLSearchParams({ ...q, code_challenge: p.challenge, code_challenge_method: "S256" })}`);
    const code = new URL(r.headers.location as string).searchParams.get("code")!;
    await between();
    const form = { grant_type: "authorization_code", code, redirect_uri: cb, client_id: app.clientId, code_verifier: p.verifier };
    return browser().req("POST", "/token", { form });
  };
  expect((await enter(async () => undefined)).statusCode).toBe(200);
  const late = await enter(() => c.services.auth.revokeUserSessions(u.id));
  expect(late.statusCode).toBe(400);
  expect(late.json().error).toBe("invalid_grant");
});

test("a form of another site cannot sign a browser in", async () => {
  const r = await browser().req("POST", "/admin/session", { form: { email: "keep@h.test", password: PW } });
  expect(r.statusCode).toBe(415);
  expect(r.cookies).toHaveLength(0);
});

test("wrong passwords: a growing wait, the same for any email, that spares the browser the person uses", async () => {
  const u = await person("guess@h.test");
  const home = await browser().login("guess@h.test", PW);
  const tryIt = (b: Client, email: string, password: string) => b.req("POST", "/admin/session", { json: { email, password } });
  for (const email of ["guess@h.test", "nobody@h.test"]) {
    for (let i = 0; i < 10; i++) expect((await tryIt(browser(), email, "wrong")).statusCode, `${email} ${i}`).toBe(401);
    const waiting = await tryIt(browser(), email, PW);
    expect(waiting.statusCode).toBe(429);
    expect(waiting.json().error.code).toBe("login_wait");
  }
  const wait = async () => {
    const r = (await c.services.db.loginAttempt.findMany({ orderBy: { failures: "desc" } }))[0]!;
    return Math.round((r.until.getTime() - r.at.getTime()) / 1000);
  };
  const hold = { data: { until: new Date(Date.now() + 60_000) } }; // the first wait is 1 s: too short for a test to lean on
  const page = browser();
  await page.pageCsrf();
  expect(await wait()).toBe(1);
  await c.services.db.loginAttempt.updateMany(hold);
  expect((await page.req("POST", "/login", { form: { email: "guess@h.test", password: PW, _csrf: page.csrf } })).statusCode).toBe(429);
  await c.services.db.loginAttempt.updateMany({ data: { failures: 40, until: new Date(Date.now() - 1000) } });
  expect((await tryIt(browser(), "guess@h.test", "wrong")).statusCode).toBe(401);
  expect(await wait()).toBe(300);
  // the mark of someone else's browser spares nobody
  const other = await browser().login("keep@h.test", PW);
  expect((await tryIt(other, "guess@h.test", PW)).statusCode).toBe(429);
  expect((await tryIt(home, "guess@h.test", PW)).statusCode).toBe(200);
  expect((await tryIt(browser(), "guess@h.test", PW)).statusCode).toBe(200); // the right one cleared the count
  const failed = await c.services.db.auditEvent.findFirstOrThrow({ where: { action: "auth.login_failed", targetId: u.id } });
  expect(failed.metadata).toMatchObject({ ip: "127.0.0.1" });
});

test("a sign-in keeps where it came from, right or wrong, with the user agent cut", async () => {
  const u = await person("where@h.test");
  const from = (password: string, ua: string) =>
    browser().req("POST", "/admin/session", { json: { email: "where@h.test", password }, headers: { "user-agent": ua } });
  await from("wrong", `curl/8.4.0 ${"x".repeat(2000)}`);
  await from(PW, "Mozilla/5.0 Test");
  const last = (where: object) => c.services.db.auditEvent.findFirstOrThrow({ where, orderBy: { at: "desc" } });
  const bad = (await last({ action: "auth.login_failed", targetId: u.id })).metadata as { userAgent: string };
  expect(bad.userAgent).toStartWith("curl/8.4.0");
  expect(bad.userAgent).toHaveLength(300);
  expect((await last({ action: "auth.login", actorId: u.id })).metadata).toEqual({
    method: "password",
    ip: "127.0.0.1",
    userAgent: "Mozilla/5.0 Test",
  });
  // staff read both in the person's activity
  const seen = (await owner.req("GET", `/admin/users/${u.id}/activity`)).json().items.map((e: { action: string }) => e.action);
  expect(seen).toEqual(expect.arrayContaining(["auth.login", "auth.login_failed"]));
});

test("parallel guesses do not slip past the count", async () => {
  const all = await Promise.all(
    Array.from({ length: 30 }, () => browser().req("POST", "/admin/session", { json: { email: "burst@h.test", password: "wrong" } })),
  );
  const checked = all.filter((r) => r.statusCode === 401).length; // 10, plus the one or two that a 1 s and a 2 s wait let by
  expect(checked).toBeGreaterThanOrEqual(10);
  expect(checked).toBeLessThanOrEqual(12);
});

test("with requireTls the password never goes to a mail server that offers no TLS", async () => {
  const seen: string[] = [];
  const server = createServer((s) => {
    s.on("error", () => undefined);
    s.write("220 plain\r\n");
    s.on("data", (d) => {
      const line = d.toString();
      seen.push(line);
      if (/^EHLO/i.test(line)) s.write("250-plain\r\n250 AUTH PLAIN LOGIN\r\n");
      else if (/^AUTH/i.test(line)) s.write("235 ok\r\n");
      else s.write("500 no\r\n");
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as { port: number };
  const o = { host: "127.0.0.1", port, user: "u", password: "secret", from: "a@b.test" };
  expect(
    await smtpMailer({ ...o, requireTls: true })
      .verify()
      .then(
        () => "sent",
        () => "refused",
      ),
  ).toBe("refused");
  expect(seen.some((l) => /^AUTH/i.test(l))).toBe(false);
  expect(
    await smtpMailer(o)
      .verify()
      .then(
        () => "sent",
        () => "refused",
      ),
  ).toBe("sent");
  server.close();
});

test("behind a proxy each person has their own address, and cannot choose it", async () => {
  const p = await setup({ TRUST_PROXY: "1", RATE_LIMIT_MAX: "2" });
  const from = (forwarded: string) =>
    new Client(p.app).req("POST", "/admin/session", {
      json: { email: "x@h.test", password: "wrong" },
      headers: { "x-forwarded-for": forwarded },
    });
  // the proxy adds the last address; what comes before it was sent by the client
  for (const fake of ["1.1.1.1", "2.2.2.2"]) expect((await from(`${fake}, 203.0.113.7`)).statusCode).toBe(401);
  expect((await from("3.3.3.3, 203.0.113.7")).statusCode).toBe(429);
  expect((await from("203.0.113.8")).statusCode).toBe(401);
  const seen = await p.services.db.auditEvent.findMany({ where: { action: "auth.login_failed" }, orderBy: { at: "asc" } });
  expect(seen.map((e) => (e.metadata as { ip: string }).ip)).toEqual(["203.0.113.7", "203.0.113.7", "203.0.113.8"]);
  await p.app.close();
});

test("the nearest proxy must be on a private network: a direct client is never believed", () => {
  const trust = trustHops(1);
  for (const ip of ["172.18.0.5", "::ffff:172.18.0.5", "10.0.1.3", "127.0.0.1"]) expect(trust(ip, 0), ip).toBe(true);
  expect(trust("203.0.113.7", 0)).toBe(false);
  expect(trust("10.0.0.1", 1)).toBe(false); // one hop only
});

test("a log directory that cannot be written is told apart, not a crash", () => {
  const dir = mkdtempSync(join(tmpdir(), "aegis-log-"));
  expect(unwritable(join(dir, "new"))).toBeNull();
  writeFileSync(join(dir, "file"), "");
  expect(unwritable(join(dir, "file"))).toBeString();
});

test("a list of addresses and ranges", () => {
  const ok = ipList("203.0.113.7, 10.8.0.0/24,2001:db8::/32");
  for (const ip of ["203.0.113.7", "::ffff:203.0.113.7", "10.8.0.200", "2001:db8::1"]) expect(ok(ip), ip).toBe(true);
  for (const ip of ["203.0.113.8", "10.8.1.1", "2001:db9::1", "", "nonsense"]) expect(ok(ip), ip).toBe(false);
  for (const bad of ["office", "10.0.0.0/33", "10.0.0.0/", "10.0.0.0/8/8", "1.2.3", "10.0.0.0/-1"])
    expect(() => ipList(bad), bad).toThrow();
});

test("STAFF_ALLOWED_IPS: platform members manage only from there, everyone else from anywhere", async () => {
  const s = await setup({ TRUST_PROXY: "1", STAFF_ALLOWED_IPS: "203.0.113.0/24" });
  const at = (ip: string) => ({ headers: { "x-forwarded-for": ip } });
  const staff = await new Client(s.app).login("owner@falevox.com.br", "owner-password-123"); // from 127.0.0.1: signing in still works
  for (const url of ["/admin/orgs", "/admin/users", "/admin/audit"]) {
    expect((await staff.req("GET", url, at("203.0.113.9"))).statusCode, url).toBe(200);
    const no = await staff.req("GET", url, at("198.51.100.1"));
    expect(no.statusCode, url).toBe(403);
    expect(no.json().error.code).toBe("ip_not_allowed");
  }
  // an address the client makes up is not the one that counts
  expect((await staff.req("GET", "/admin/orgs", at("203.0.113.9, 198.51.100.1"))).statusCode).toBe(403);
  expect((await staff.req("GET", "/admin/session", at("198.51.100.1"))).json().refusedIp).toBe("198.51.100.1");
  expect((await staff.req("GET", "/admin/session", at("203.0.113.9"))).json().refusedIp).toBeNull();

  const acme = (await staff.req("POST", "/admin/orgs", { json: { slug: "acme", name: "Acme" }, ...at("203.0.113.9") })).json().id;
  const u = await s.services.users.create({ email: "client@h.test", name: "Client" });
  await s.services.credentials.setPassword(u.id, PW);
  await s.services.orgs.addMember(acme, u.id, "OWNER");
  const client = await new Client(s.app).login("client@h.test", PW);
  expect((await client.req("GET", `/admin/orgs/${acme}/members`, at("198.51.100.1"))).statusCode).toBe(200);
  expect((await client.req("GET", "/admin/session", at("198.51.100.1"))).json().refusedIp).toBeNull();
  await s.app.close();
});
