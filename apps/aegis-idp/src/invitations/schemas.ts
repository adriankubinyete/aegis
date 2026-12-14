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
export const createdInvitation = invitationDto.extend({ token: z.string().describe("shown once; deliver to the invitee out-of-band") });
export const acceptBody = z.object({
  token: z.string().min(20).max(200),
  name: z.string().min(1).max(120).optional(),
  password: z.string().min(12).max(256).optional(),
});
export const acceptResponse = z.object({ orgId: uuid, userId: uuid });
