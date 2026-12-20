// Who needs a look: the same rule counts them on the overview and lists them on the members page.
import { opensApp } from "./app-access";

/** a person (not a service account) who can sign in */
export const activePerson = { kind: "HUMAN", status: "ACTIVE" } as const;
/** no passkey and no confirmed authenticator app */
export const noFactor = { passkeys: { none: {} }, OR: [{ totp: null }, { totp: { confirmedAt: null } }] };
/** days without a sign-in or a token, after which an account counts as unused */
export const UNUSED_DAYS = 90;
export const USAGES = ["no_org", "no_app", "unused"] as const;
export type Usage = (typeof USAGES)[number];
/**
 * Accounts that may be left over, for a person to review. Never service accounts nor people with access to Aegis.
 * `no_org`: in no organization. `no_app`: no application anywhere, and manages no organization (those use the console).
 * `unused`: nothing for UNUSED_DAYS; a newer account that never signed in is not there yet.
 */
export function usageWhere(usage: Usage, now = Date.now()) {
  const person = { kind: "HUMAN" as const, aegis: null };
  if (usage === "no_org") return { ...person, memberships: { none: {} } };
  const useful = { OR: [{ orgRole: { not: "MEMBER" as const } }, opensApp()] };
  if (usage === "no_app") return { ...person, memberships: { none: useful } };
  const cut = { lt: new Date(now - UNUSED_DAYS * 86_400_000) };
  return { ...person, OR: [{ lastSeenAt: cut }, { lastSeenAt: null, createdAt: cut }] };
}
/** a membership with no application, in an org that has at least one to give */
export const noApp = {
  NOT: opensApp(),
  org: { apps: { some: {} } },
};
