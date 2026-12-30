import { z } from "zod";
import { email, uuid } from "../common/schemas";
import { delivery } from "../credentials";

export const invitationDto = z.object({
  id: uuid,
  orgId: uuid,
  email: z.string(),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  roleIds: z.array(uuid).describe("roles given to this person, outside the groups"),
  groupIds: z.array(uuid).describe("the access groups the person joins on accepting"),
  expiresAt: z.date(),
  acceptedAt: z.date().nullable(),
  revokedAt: z.date().nullable().describe("canceled at"),
  lastSentAt: z.date().nullable().describe("when a link last went out by email"),
});
export const inviteState = z.enum(["pending", "accepted", "expired", "canceled"]);
export const invitationParams = z.object({ id: uuid, invitationId: uuid });
export const newLinkBody = z.object({ delivery });
export const createInvitationBody = z.object({
  email,
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]).default("MEMBER"),
  roleIds: z.array(uuid).max(100).default([]).describe("extra roles, outside the groups"),
  groupIds: z.array(uuid).max(50).default([]).describe("access groups of this organization"),
  delivery: delivery.default("email").describe("email: only the inbox gets the link; link: it comes back to hand over"),
});
export const createdInvitation = invitationDto.extend({
  token: z.string().nullable().describe("shown once; null when it was emailed"),
  link: z
    .string()
    .nullable()
    .describe("invite page for the invitee (token in the URL fragment, never sent to servers); shown once, null when it was emailed"),
  emailed: z
    .boolean()
    .describe("true: only the inbox has the link. false: deliver `link` yourself (asked for, no SMTP_HOST, or the send failed)"),
});
export const acceptBody = z.object({
  token: z.string().min(20).max(200),
  name: z.string().min(1).max(120).optional(),
  password: z.string().min(12).max(256).optional(),
});
export const acceptResponse = z.object({ orgId: uuid, userId: uuid });
export const previewBody = z.object({ token: z.string().min(20).max(200) });
export const previewResponse = z.object({
  orgName: z.string(),
  orgIcon: z.string().nullable().describe("the icon of the organization as a `data:` URL, if it has one"),
  email: z.string(),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  hasAccount: z.boolean().describe("the invited email already has an Aegis account: sign in as it to accept"),
  needsActivation: z.boolean().describe("the account has no password yet: it must be activated with its own link first"),
  signedInAs: z.string().nullable().describe("email of this browser's session (with its second factor done), if any"),
  fromApp: z.boolean().describe("an application sent it: the person goes on in that app, not in the console"),
});
