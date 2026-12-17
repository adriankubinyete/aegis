import { afterAll, beforeAll, expect, test } from "bun:test";
import { checkMailer, fakeMailer } from "../src/common/mailer";
import { accessLevel } from "../src/observability";
import { Client, type Ctx, setup } from "./helpers";

type Line = Record<string, unknown> & { level: number; msg: string };
let c: Ctx;
const lines: Line[] = [];
const mail = fakeMailer();
const WARN = 40,
  INFO = 30,
  DEBUG = 20;

beforeAll(async () => {
  c = await setup({ LOG_LEVEL: "debug" }, { write: (l) => void lines.push(JSON.parse(l)) }, { mailer: mail.mailer });
});
afterAll(() => c.app.close());

/**
 * The lines written while `run` ran, and after: some work is not awaited by the answer. With `msg`, waits until a line
 * with that message is written (at most 5 s: a slow CI runner needs more than a fixed pause); without it, 150 ms.
 */
async function during(run: () => Promise<unknown>, msg?: string) {
  lines.length = 0;
  await run();
  if (!msg) await Bun.sleep(150);
  else for (const end = Date.now() + 5000; Date.now() < end && !lines.some((l) => l.msg === msg); ) await Bun.sleep(20);
  return [...lines];
}
const access = (ls: Line[]) => ls.find((l) => l.msg === "request")!;

test("levels: 5xx error, refused warn, expected refusals info, assets debug only when they work", () => {
  expect(accessLevel("/token", 500, "internal_error")).toBe("error");
  expect(accessLevel("/admin/orgs", 409, "conflict")).toBe("warn");
  expect(accessLevel("/authorize", 303, "access_denied")).toBe("warn");
  expect(accessLevel("/admin/session", 401, "unauthorized")).toBe("info");
  expect(accessLevel("/login", 200)).toBe("info");
  expect(accessLevel("/static/*", 304)).toBe("debug");
  expect(accessLevel("/static/*", 404)).toBe("warn");
  expect(accessLevel("/readyz", 503)).toBe("error");
});

test("a page asset is a debug line", async () => {
  const ls = await during(() => new Client(c.app).req("GET", "/static/http.js"));
  expect(access(ls)).toMatchObject({ level: DEBUG, status: 200 });
});

test("an unknown route says which one, with nothing private; the DevTools probe is quiet", async () => {
  const cl = new Client(c.app);
  const token = "abcdefghijklmnopqrstuvwxyz0123456789";
  const ls = await during(() => cl.req("GET", `/nope/ana%40example.com/${token}?code=secret`));
  expect(access(ls)).toMatchObject({ level: INFO, status: 404, error: "route_not_found", reason: "/nope/[email]/[...]" });
  expect(JSON.stringify(ls)).not.toMatch(/ana%40|abcdefghij|secret/);
  const probe = await during(() => cl.req("GET", "/.well-known/appspecific/com.chrome.devtools.json"));
  expect(access(probe)).toMatchObject({ level: DEBUG, status: 204 });
});

test("a missing console script is a 404, never the page", async () => {
  expect((await new Client(c.app).req("GET", "/console/assets/gone-123.js")).statusCode).toBe(404);
});

test("a wrong password says so, in the audit line and in the access line, without the email", async () => {
  const cl = new Client(c.app);
  await cl.pageCsrf();
  const ls = await during(() =>
    cl.req("POST", "/login", { form: { email: "typed@example.com", password: "wrong-password", _csrf: cl.csrf } }),
  );
  expect(access(ls)).toMatchObject({ level: WARN, status: 401, error: "invalid_credentials" });
  const audit = ls.find((l) => l.msg === "auth.login_failed")!;
  expect(audit).toMatchObject({ level: WARN, ns: "audit", reason: "bad_credentials", reqId: access(ls).reqId });
  expect(JSON.stringify(ls)).not.toContain("typed@example.com");
  expect(JSON.stringify(ls)).not.toContain("wrong-password");
});

test("OAuth errors and invalid input carry their reason", async () => {
  const cl = new Client(c.app);
  const token = await during(() => cl.req("POST", "/token", { form: { grant_type: "client_credentials", client_id: "nope" } }));
  expect(access(token)).toMatchObject({ level: WARN, error: "invalid_client", reason: "Client authentication failed" });
  const authorize = await during(() => cl.req("GET", "/authorize?client_id=nope&redirect_uri=http://localhost/cb"));
  expect(access(authorize)).toMatchObject({ level: WARN, error: "unknown_client" });
  const invalid = await during(() => cl.req("POST", "/admin/session", { json: { email: 1 } }));
  expect(access(invalid)).toMatchObject({ level: WARN, status: 400, error: "validation_error" });
  expect(String(access(invalid).reason)).toContain("/password");
});

test("a refused request says why, with emails masked", async () => {
  const { uniformErrorHandler, AppError } = await import("../src/common/errors");
  const req = { id: "r", log: { error() {} } } as any;
  const reply = { status: () => ({ send: (b: unknown) => b }) } as any;
  uniformErrorHandler(new AppError(409, "conflict", "Sign in as ana@example.com first"), req, reply);
  expect(req.logError).toEqual({ error: "conflict", reason: "Sign in as [email] first" });
});

test("forgot password: says why nothing was sent, or that it was", async () => {
  const cl = new Client(c.app);
  await cl.pageCsrf();
  const ask = (email: string, msg: string) => during(() => cl.req("POST", "/password/forgot", { json: { email } }), msg);
  const unknown = await ask("nobody@example.com", "password link not sent");
  expect(unknown.find((l) => l.msg === "password link not sent")).toMatchObject({ level: INFO, ns: "mail", reason: "no_active_account" });
  expect(JSON.stringify(unknown)).not.toContain("nobody@example.com");
  const owner = "owner@falevox.com.br";
  expect((await ask(owner, "email sent")).map((l) => l.msg)).toContain("email sent");
  expect(mail.sent).toHaveLength(1);
  expect((await ask(owner, "password link not sent")).find((l) => l.msg === "password link not sent")).toMatchObject({
    reason: "asked_minutes_ago",
  });
});

test("the start check says whether email works, and never throws", async () => {
  const seen: string[] = [];
  const log = {
    info: (_o: object, m: string) => void seen.push(`info ${m}`),
    warn: (_o: object, m: string) => void seen.push(`warn ${m}`),
  };
  await checkMailer(null, log);
  await checkMailer(fakeMailer().mailer, log);
  await checkMailer(fakeMailer({ fail: true }).mailer, log);
  expect(seen).toEqual(["info email is off: SMTP_HOST is not set", "info smtp ready", "warn smtp check failed: emails will not go out"]);
});
