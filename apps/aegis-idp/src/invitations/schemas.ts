import { z } from "zod";
import { email, uuid } from "../common/schemas";

export const invitationDto = z.object({
  id: uuid,
  orgId: uuid,
  email: z.string(),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  roleIds: z.array(uuid),
  expiresAt: z.date(),
  acceptedAt: z.date().nullable(),
});
export const createInvitationBody = z.object({
  email,
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]).default("MEMBER"),
  roleIds: z.array(uuid).max(100).default([]),
});
export const createdInvitation = invitationDto.extend({
  token: z.string().describe("shown once"),
  link: z.string().describe("invite page for the invitee (token in the URL fragment, never sent to servers); shown once"),
  emailed: z.boolean().describe("true: the link was emailed (SMTP_URL set and the send worked). false: deliver the link yourself"),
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
  email: z.string(),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  hasAccount: z.boolean().describe("the invited email already has an Aegis account: sign in as it to accept"),
  signedInAs: z.string().nullable().describe("email of this browser's session (with its second factor done), if any"),
});
