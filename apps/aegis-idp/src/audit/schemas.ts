import { z } from "zod";
import { uuid } from "../common/schemas";

export const auditDto = z.object({
  id: uuid,
  at: z.date(),
  actorId: uuid.nullable(),
  orgId: uuid.nullable(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  metadata: z.unknown(),
  requestId: z.string().nullable(),
});
export const auditQuery = z.object({ orgId: uuid.optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
