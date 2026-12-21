import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const HOOK = "https://hooks.example.test/feedback";

beforeAll(async () => {
  c = await setup({ FEEDBACK_WEBHOOK_URL: HOOK });
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
});
afterAll(() => c.app.close());

test("the message goes to the webhook with who sent it; a refusal is a 502", async () => {
  expect((await owner.req("GET", "/admin/session")).json().feedbackEnabled).toBe(true);
  const real = globalThis.fetch;
  const sent: { url: string; body: any }[] = [];
  let status = 200;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(null, { status });
  }) as typeof fetch;
  try {
    const r = await owner.req("POST", "/me/feedback", { json: { message: "  falta um botão  ", page: "/console/aegis" } });
    expect(r.statusCode, r.body).toBe(204);
    expect(sent[0]!.url).toBe(HOOK);
    expect(sent[0]!.body).toMatchObject({
      type: "aegis.feedback",
      message: "falta um botão",
      page: "/console/aegis",
      user: { email: "owner@example.com" },
    });
    status = 500;
    expect((await owner.req("POST", "/me/feedback", { json: { message: "oi", page: "/" } })).statusCode).toBe(502);
    expect((await owner.req("POST", "/me/feedback", { json: { message: "x".repeat(2001), page: "/" } })).statusCode).toBe(400);
  } finally {
    globalThis.fetch = real;
  }
});
