// Who needs a look: the same rule counts them on the overview and lists them on the members page.

/** a person (not a service account) who can sign in */
export const activePerson = { kind: "HUMAN", status: "ACTIVE" } as const;
/** no passkey and no confirmed authenticator app */
export const noFactor = { passkeys: { none: {} }, OR: [{ totp: null }, { totp: { confirmedAt: null } }] };
/** a membership with no application besides Aegis itself, in an org that has at least one to give */
export const noApp = {
  access: { none: { entitlement: { application: { system: false } } } },
  org: { apps: { some: { application: { system: false } } } },
};
