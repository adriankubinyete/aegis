import { z } from "zod";
import { pageQuery } from "../common/paging";
import { uuid } from "../common/schemas";

export const auditDto = z.object({
  id: uuid,
  at: z.date(),
  actorId: uuid.nullable(),
  actorAppId: uuid.nullable().describe("the application that acted through /v1; `actorId` is then the person it says it acted for"),
  orgId: uuid.nullable(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  metadata: z.unknown(),
  requestId: z.string().nullable(),
});
export const auditQuery = z.object({
  orgId: uuid.optional(),
  actor: z.string().email().max(254).optional().describe("email of the user who acted"),
  action: z.string().max(64).optional().describe("prefix, e.g. `auth.` or `user.suspend`"),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  cursor: z.string().max(200).optional().describe("`nextCursor` of the previous page"),
  offset: pageQuery.shape.offset,
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export const auditPage = z.object({
  items: z.array(
    auditDto.extend({
      actorEmail: z.string().nullable(),
      actorAvatarUpdatedAt: z.date().nullable().describe("the actor's picture: /users/{actorId}/avatar; null = none"),
      actorAppName: z.string().nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
  total: z.number().int().describe("events matching the filters, all pages"),
});
