import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Why there is no access. `not_authorized`: the person (or the organization) is fine in Aegis, only the use of your
 * application was taken away. `inactive`: the account, the membership or the organization is suspended or gone.
 */
export type NoAccessReason = "not_authorized" | "inactive";
/** What Aegis sends. `access: false`: end this person's (or this organization's) sessions in your application. */
export type WebhookEvent = { timestamp: string } & (
  | { type: "member.updated"; data: { org_id: string; user_id: string; access: boolean; reason?: NoAccessReason; roles: string[] } }
  | { type: "org.updated"; data: { org_id: string; name: string | null; access: boolean; reason?: NoAccessReason } }
  /** end the sessions whose `auth_time` (token claim) is before `before`; a newer sign-in stays */
  | { type: "user.signed_out"; data: { user_id: string; before: number } }
  /** the account is gone for good: erase or anonymize what you keep about the person */
  | { type: "user.deleted"; data: { user_id: string } }
  | { type: "ping"; data: Record<string, never> }
);
const TOLERANCE = 5 * 60;

/**
 * Checks the signature and the age of a call, and returns the event. Throws otherwise. `rawBody` is the text as it
 * arrived: parse nothing before. Standard Webhooks, so any library of that standard works too.
 */
export function verifyWebhook(secret: string, headers: Headers, rawBody: string, opts: { now?: number } = {}): WebhookEvent {
  const id = headers.get("webhook-id"),
    ts = headers.get("webhook-timestamp"),
    sent = headers.get("webhook-signature");
  if (!id || !ts || !sent) throw new Error("missing webhook headers");
  if (!(Math.abs((opts.now ?? Date.now()) / 1000 - Number(ts)) <= TOLERANCE)) throw new Error("webhook too old");
  const want = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64"))
    .update(`${id}.${ts}.${rawBody}`)
    .digest();
  const good = sent.split(" ").some((s) => {
    const got = Buffer.from(s.startsWith("v1,") ? s.slice(3) : "", "base64");
    return got.length === want.length && timingSafeEqual(got, want);
  });
  if (!good) throw new Error("bad webhook signature");
  return JSON.parse(rawBody) as WebhookEvent;
}
